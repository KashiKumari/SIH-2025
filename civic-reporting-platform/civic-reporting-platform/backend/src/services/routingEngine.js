const db = require('../config/database');
const logger = require('../utils/logger');
const { cache } = require('../config/redis');

class RoutingEngine {
  constructor() {
    this.routingRules = new Map();
    this.departmentCapacity = new Map();
    this.loadRoutingRules();
  }

  // Load routing rules from database and cache
  async loadRoutingRules() {
    try {
      const rules = await db('categories')
        .leftJoin('departments', 'categories.default_department_id', 'departments.id')
        .select([
          'categories.id as category_id',
          'categories.name as category_name',
          'categories.routing_rules',
          'categories.priority_level',
          'departments.id as department_id',
          'departments.name as department_name',
          'departments.service_areas',
          'departments.priority_weight'
        ]);

      for (const rule of rules) {
        this.routingRules.set(rule.category_id, {
          categoryName: rule.category_name,
          defaultDepartment: rule.department_id,
          departmentName: rule.department_name,
          priorityLevel: rule.priority_level,
          priorityWeight: rule.priority_weight || 1,
          serviceAreas: rule.service_areas || [],
          customRules: rule.routing_rules || {}
        });
      }

      logger.info(`Loaded ${this.routingRules.size} routing rules`);
    } catch (error) {
      logger.error('Error loading routing rules:', error);
    }
  }

  // Calculate department workload
  async calculateDepartmentWorkload(departmentId) {
    try {
      const cacheKey = `department_workload:${departmentId}`;
      let workload = await cache.get(cacheKey);

      if (!workload) {
        // Count active reports assigned to department
        const activeReports = await db('reports')
          .where('assigned_department_id', departmentId)
          .whereIn('status', ['submitted', 'acknowledged', 'in_progress'])
          .count('id as count')
          .first();

        // Count reports by priority
        const priorityBreakdown = await db('reports')
          .where('assigned_department_id', departmentId)
          .whereIn('status', ['submitted', 'acknowledged', 'in_progress'])
          .select('priority')
          .count('id as count')
          .groupBy('priority');

        // Calculate weighted workload
        let weightedLoad = 0;
        const priorityWeights = { urgent: 4, high: 3, medium: 2, low: 1 };
        
        priorityBreakdown.forEach(item => {
          const weight = priorityWeights[item.priority] || 1;
          weightedLoad += parseInt(item.count) * weight;
        });

        workload = {
          totalReports: parseInt(activeReports.count),
          weightedLoad,
          priorityBreakdown: priorityBreakdown.reduce((acc, item) => {
            acc[item.priority] = parseInt(item.count);
            return acc;
          }, {}),
          lastUpdated: new Date()
        };

        // Cache for 10 minutes
        await cache.set(cacheKey, workload, 600);
      }

      return workload;
    } catch (error) {
      logger.error('Error calculating department workload:', error);
      return { totalReports: 0, weightedLoad: 0, priorityBreakdown: {} };
    }
  }

  // Get department capacity and performance metrics
  async getDepartmentMetrics(departmentId) {
    try {
      const cacheKey = `department_metrics:${departmentId}`;
      let metrics = await cache.get(cacheKey);

      if (!metrics) {
        // Average resolution time for department
        const avgResolution = await db('reports')
          .where('assigned_department_id', departmentId)
          .whereNotNull('resolved_at')
          .select(db.raw('AVG(EXTRACT(EPOCH FROM (resolved_at - submitted_at))/3600) as avg_hours'))
          .first();

        // Response time (time to acknowledge)
        const avgResponse = await db('reports')
          .where('assigned_department_id', departmentId)
          .whereNotNull('acknowledged_at')
          .select(db.raw('AVG(EXTRACT(EPOCH FROM (acknowledged_at - submitted_at))/3600) as avg_hours'))
          .first();

        // Success rate (resolved vs total)
        const successRate = await db('reports')
          .where('assigned_department_id', departmentId)
          .select(
            db.raw('COUNT(*) as total'),
            db.raw('COUNT(CASE WHEN status = \'resolved\' THEN 1 END) as resolved')
          )
          .first();

        metrics = {
          avgResolutionHours: parseFloat(avgResolution.avg_hours) || 24,
          avgResponseHours: parseFloat(avgResponse.avg_hours) || 2,
          successRate: successRate.total > 0 ? (successRate.resolved / successRate.total) : 0.5,
          performanceScore: this.calculatePerformanceScore(
            parseFloat(avgResolution.avg_hours) || 24,
            parseFloat(avgResponse.avg_hours) || 2,
            successRate.total > 0 ? (successRate.resolved / successRate.total) : 0.5
          )
        };

        // Cache for 1 hour
        await cache.set(cacheKey, metrics, 3600);
      }

      return metrics;
    } catch (error) {
      logger.error('Error getting department metrics:', error);
      return {
        avgResolutionHours: 24,
        avgResponseHours: 2,
        successRate: 0.5,
        performanceScore: 0.5
      };
    }
  }

  // Calculate performance score (0-1, higher is better)
  calculatePerformanceScore(resolutionHours, responseHours, successRate) {
    const resolutionScore = Math.max(0, 1 - (resolutionHours / 72)); // 72 hours = 0 score
    const responseScore = Math.max(0, 1 - (responseHours / 8)); // 8 hours = 0 score
    return (resolutionScore * 0.4) + (responseScore * 0.3) + (successRate * 0.3);
  }

  // Check if department serves specific location
  checkLocationMatch(serviceAreas, reportLocation) {
    if (!serviceAreas || serviceAreas.length === 0) return true;
    if (!reportLocation) return true;

    const location = reportLocation.toLowerCase();
    return serviceAreas.some(area => {
      const areaName = area.name?.toLowerCase() || '';
      return location.includes(areaName) || areaName.includes(location);
    });
  }

  // Main routing function
  async routeReport(reportData) {
    try {
      const { categoryId, priority, latitude, longitude, address, description } = reportData;
      
      // Get routing rule for category
      const rule = this.routingRules.get(categoryId);
      if (!rule) {
        logger.warn(`No routing rule found for category ${categoryId}`);
        return { departmentId: null, confidence: 0, reason: 'No routing rule found' };
      }

      // Get all possible departments for this category
      let candidateDepartments = [];

      // Check if there are alternative departments based on workload
      const alternativeDepts = await db('departments')
        .where('status', 'active')
        .select(['id', 'name', 'service_areas', 'priority_weight']);

      for (const dept of alternativeDepts) {
        let score = 0;
        let reasons = [];

        // Base score from category rule
        if (dept.id === rule.defaultDepartment) {
          score += 50;
          reasons.push('Default department for category');
        }

        // Location matching
        if (this.checkLocationMatch(dept.service_areas, address)) {
          score += 30;
          reasons.push('Services this location');
        }

        // Department workload (lower is better)
        const workload = await this.calculateDepartmentWorkload(dept.id);
        const workloadScore = Math.max(0, 20 - (workload.weightedLoad / 2));
        score += workloadScore;
        reasons.push(`Current workload: ${workload.totalReports} reports`);

        // Department performance
        const metrics = await this.getDepartmentMetrics(dept.id);
        score += metrics.performanceScore * 20;
        reasons.push(`Performance score: ${(metrics.performanceScore * 100).toFixed(1)}%`);

        // Priority weight
        score += (dept.priority_weight || 1) * 5;

        candidateDepartments.push({
          departmentId: dept.id,
          departmentName: dept.name,
          score,
          confidence: Math.min(1, score / 100),
          reasons,
          workload: workload.totalReports,
          metrics
        });
      }

      // Sort by score
      candidateDepartments.sort((a, b) => b.score - a.score);

      // Handle urgent priority reports
      if (priority === 'urgent') {
        // For urgent reports, prefer departments with better response times
        candidateDepartments.sort((a, b) => {
          return (a.metrics.avgResponseHours || 24) - (b.metrics.avgResponseHours || 24);
        });
      }

      const bestMatch = candidateDepartments[0];
      
      if (!bestMatch) {
        return { 
          departmentId: rule.defaultDepartment, 
          confidence: 0.5, 
          reason: 'Using default department' 
        };
      }

      // Log routing decision
      logger.info(`Report routed to ${bestMatch.departmentName} (Score: ${bestMatch.score.toFixed(2)}, Workload: ${bestMatch.workload})`);

      return {
        departmentId: bestMatch.departmentId,
        departmentName: bestMatch.departmentName,
        confidence: bestMatch.confidence,
        score: bestMatch.score,
        reasons: bestMatch.reasons,
        alternatives: candidateDepartments.slice(1, 3), // Top 2 alternatives
        workloadInfo: {
          assignedDepartmentLoad: bestMatch.workload,
          avgResolutionHours: bestMatch.metrics.avgResolutionHours
        }
      };

    } catch (error) {
      logger.error('Error in report routing:', error);
      
      // Fallback to default department
      const rule = this.routingRules.get(reportData.categoryId);
      return {
        departmentId: rule?.defaultDepartment || null,
        confidence: 0.3,
        reason: 'Error in routing, using fallback',
        error: error.message
      };
    }
  }

  // Update routing rules (for admin configuration)
  async updateRoutingRule(categoryId, newRules) {
    try {
      await db('categories')
        .where('id', categoryId)
        .update({
          routing_rules: newRules,
          updated_at: db.fn.now()
        });

      // Reload rules
      await this.loadRoutingRules();
      
      logger.info(`Updated routing rules for category ${categoryId}`);
      return { success: true };
    } catch (error) {
      logger.error('Error updating routing rules:', error);
      return { success: false, error: error.message };
    }
  }

  // Get routing statistics
  async getRoutingStats(timeframe = '7d') {
    try {
      const interval = timeframe === '24h' ? "NOW() - INTERVAL '24 hours'" : 
                      timeframe === '7d' ? "NOW() - INTERVAL '7 days'" :
                      "NOW() - INTERVAL '30 days'";

      const stats = await db('reports')
        .join('departments', 'reports.assigned_department_id', 'departments.id')
        .join('categories', 'reports.category_id', 'categories.id')
        .where('reports.submitted_at', '>=', db.raw(interval))
        .select([
          'departments.name as department_name',
          'categories.name as category_name',
          'reports.priority',
          db.raw('COUNT(*) as count'),
          db.raw('AVG(EXTRACT(EPOCH FROM (COALESCE(acknowledged_at, NOW()) - submitted_at))/3600) as avg_response_hours')
        ])
        .groupBy('departments.id', 'departments.name', 'categories.id', 'categories.name', 'reports.priority')
        .orderBy('count', 'desc');

      return {
        timeframe,
        totalReports: stats.reduce((sum, item) => sum + parseInt(item.count), 0),
        departmentBreakdown: stats,
        averageResponseTime: stats.reduce((sum, item, index, array) => 
          sum + (parseFloat(item.avg_response_hours || 0) / array.length), 0
        )
      };
    } catch (error) {
      logger.error('Error getting routing stats:', error);
      return { error: error.message };
    }
  }

  // Rebalance workload across departments
  async rebalanceWorkload() {
    try {
      const departments = await db('departments')
        .where('status', 'active')
        .select(['id', 'name']);

      const rebalanceActions = [];

      for (const dept of departments) {
        const workload = await this.calculateDepartmentWorkload(dept.id);
        
        // If department is overloaded (>20 active reports), try to reassign
        if (workload.totalReports > 20) {
          const overloadedReports = await db('reports')
            .where('assigned_department_id', dept.id)
            .where('status', 'submitted') // Only reassign new reports
            .orderBy('submitted_at', 'desc')
            .limit(5); // Reassign up to 5 reports

          for (const report of overloadedReports) {
            const newRouting = await this.routeReport({
              categoryId: report.category_id,
              priority: report.priority,
              address: report.address,
              description: report.description
            });

            if (newRouting.departmentId && newRouting.departmentId !== dept.id) {
              await db('reports')
                .where('id', report.id)
                .update({ assigned_department_id: newRouting.departmentId });

              rebalanceActions.push({
                reportId: report.id,
                fromDepartment: dept.name,
                toDepartment: newRouting.departmentName,
                reason: 'Workload rebalancing'
              });
            }
          }
        }
      }

      if (rebalanceActions.length > 0) {
        logger.info(`Rebalanced ${rebalanceActions.length} reports across departments`);
      }

      return { 
        success: true, 
        actionsPerformed: rebalanceActions.length,
        actions: rebalanceActions 
      };
    } catch (error) {
      logger.error('Error rebalancing workload:', error);
      return { success: false, error: error.message };
    }
  }
}

// Create singleton instance
const routingEngine = new RoutingEngine();

// Refresh routing rules every hour
setInterval(() => {
  routingEngine.loadRoutingRules();
}, 60 * 60 * 1000);

// Auto-rebalance workload every 4 hours
setInterval(() => {
  routingEngine.rebalanceWorkload();
}, 4 * 60 * 60 * 1000);

module.exports = routingEngine;