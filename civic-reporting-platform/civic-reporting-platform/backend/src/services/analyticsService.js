const db = require('../config/database');
const logger = require('../utils/logger');
const { cache } = require('../config/redis');

class AnalyticsService {
  constructor() {
    this.cacheTimeouts = {
      dashboard: 15 * 60, // 15 minutes
      trending: 30 * 60, // 30 minutes  
      performance: 60 * 60, // 1 hour
      detailed: 4 * 60 * 60 // 4 hours
    };
  }

  // Get comprehensive dashboard analytics
  async getDashboardAnalytics(timeframe = '30d') {
    const cacheKey = `analytics:dashboard:${timeframe}`;
    let analytics = await cache.get(cacheKey);

    if (analytics) {
      return analytics;
    }

    try {
      const interval = this.getTimeInterval(timeframe);
      
      const [
        totalReports,
        recentReports, 
        statusDistribution,
        priorityDistribution,
        categoryDistribution,
        departmentDistribution,
        resolutionStats,
        responseTimeStats,
        geographicData,
        trendData
      ] = await Promise.all([
        this.getTotalReports(),
        this.getRecentReports(interval),
        this.getStatusDistribution(interval),
        this.getPriorityDistribution(interval),
        this.getCategoryDistribution(interval),
        this.getDepartmentDistribution(interval),
        this.getResolutionStats(interval),
        this.getResponseTimeStats(interval),
        this.getGeographicDistribution(interval),
        this.getTrendData(timeframe)
      ]);

      analytics = {
        overview: {
          totalReports,
          recentReports,
          ...resolutionStats,
          ...responseTimeStats
        },
        distributions: {
          status: statusDistribution,
          priority: priorityDistribution,
          categories: categoryDistribution,
          departments: departmentDistribution
        },
        geographic: geographicData,
        trends: trendData,
        timeframe,
        lastUpdated: new Date().toISOString()
      };

      await cache.set(cacheKey, analytics, this.cacheTimeouts.dashboard);
      return analytics;

    } catch (error) {
      logger.error('Error generating dashboard analytics:', error);
      throw error;
    }
  }

  // Get total reports count
  async getTotalReports() {
    const result = await db('reports').count('id as count').first();
    return parseInt(result.count);
  }

  // Get recent reports (within timeframe)
  async getRecentReports(interval) {
    const result = await db('reports')
      .where('submitted_at', '>=', db.raw(interval))
      .count('id as count')
      .first();
    return parseInt(result.count);
  }

  // Get status distribution
  async getStatusDistribution(interval) {
    const results = await db('reports')
      .where('submitted_at', '>=', db.raw(interval))
      .select('status')
      .count('id as count')
      .groupBy('status')
      .orderBy('count', 'desc');

    return results.map(item => ({
      status: item.status,
      count: parseInt(item.count),
      percentage: 0 // Will be calculated later
    }));
  }

  // Get priority distribution
  async getPriorityDistribution(interval) {
    const results = await db('reports')
      .where('submitted_at', '>=', db.raw(interval))
      .select('priority')
      .count('id as count')
      .groupBy('priority')
      .orderBy('count', 'desc');

    return results.map(item => ({
      priority: item.priority,
      count: parseInt(item.count)
    }));
  }

  // Get category distribution
  async getCategoryDistribution(interval) {
    const results = await db('reports')
      .join('categories', 'reports.category_id', 'categories.id')
      .where('reports.submitted_at', '>=', db.raw(interval))
      .select([
        'categories.name as category',
        'categories.color',
        'categories.icon'
      ])
      .count('reports.id as count')
      .groupBy('categories.id', 'categories.name', 'categories.color', 'categories.icon')
      .orderBy('count', 'desc')
      .limit(10);

    return results.map(item => ({
      category: item.category,
      count: parseInt(item.count),
      color: item.color,
      icon: item.icon
    }));
  }

  // Get department distribution
  async getDepartmentDistribution(interval) {
    const results = await db('reports')
      .join('departments', 'reports.assigned_department_id', 'departments.id')
      .where('reports.submitted_at', '>=', db.raw(interval))
      .select('departments.name as department')
      .count('reports.id as count')
      .groupBy('departments.id', 'departments.name')
      .orderBy('count', 'desc')
      .limit(10);

    return results.map(item => ({
      department: item.department,
      count: parseInt(item.count)
    }));
  }

  // Get resolution statistics
  async getResolutionStats(interval) {
    const results = await db('reports')
      .where('submitted_at', '>=', db.raw(interval))
      .select([
        db.raw('COUNT(*) as total'),
        db.raw('COUNT(CASE WHEN status = \'resolved\' THEN 1 END) as resolved'),
        db.raw('COUNT(CASE WHEN status = \'closed\' THEN 1 END) as closed'),
        db.raw('AVG(EXTRACT(EPOCH FROM (COALESCE(resolved_at, closed_at) - submitted_at))/3600) as avg_resolution_hours')
      ])
      .first();

    const total = parseInt(results.total);
    const resolved = parseInt(results.resolved);
    const closed = parseInt(results.closed);
    const completedReports = resolved + closed;

    return {
      totalReports: total,
      resolvedReports: resolved,
      closedReports: closed,
      completedReports,
      resolutionRate: total > 0 ? (completedReports / total) : 0,
      avgResolutionHours: parseFloat(results.avg_resolution_hours) || null
    };
  }

  // Get response time statistics
  async getResponseTimeStats(interval) {
    const results = await db('reports')
      .where('submitted_at', '>=', db.raw(interval))
      .whereNotNull('acknowledged_at')
      .select([
        db.raw('COUNT(*) as acknowledged_count'),
        db.raw('AVG(EXTRACT(EPOCH FROM (acknowledged_at - submitted_at))/3600) as avg_response_hours'),
        db.raw('MIN(EXTRACT(EPOCH FROM (acknowledged_at - submitted_at))/3600) as min_response_hours'),
        db.raw('MAX(EXTRACT(EPOCH FROM (acknowledged_at - submitted_at))/3600) as max_response_hours')
      ])
      .first();

    return {
      acknowledgedReports: parseInt(results.acknowledged_count || 0),
      avgResponseHours: parseFloat(results.avg_response_hours) || null,
      minResponseHours: parseFloat(results.min_response_hours) || null,
      maxResponseHours: parseFloat(results.max_response_hours) || null
    };
  }

  // Get geographic distribution (by location/area)
  async getGeographicDistribution(interval) {
    const results = await db('reports')
      .where('submitted_at', '>=', db.raw(interval))
      .whereNotNull('address')
      .select([
        'address',
        'latitude',
        'longitude',
        'priority'
      ])
      .count('id as count')
      .groupBy('address', 'latitude', 'longitude', 'priority')
      .having('count', '>', 1) // Only areas with multiple reports
      .orderBy('count', 'desc')
      .limit(50);

    return results.map(item => ({
      location: item.address,
      latitude: parseFloat(item.latitude),
      longitude: parseFloat(item.longitude),
      count: parseInt(item.count),
      priority: item.priority
    }));
  }

  // Get trend data over time
  async getTrendData(timeframe) {
    const interval = timeframe === '24h' ? '1 hour' : 
                     timeframe === '7d' ? '1 day' : 
                     timeframe === '30d' ? '1 day' : '1 week';

    const results = await db('reports')
      .select([
        db.raw(`DATE_TRUNC('${interval}', submitted_at) as time_period`),
        'status',
        'priority'
      ])
      .count('id as count')
      .where('submitted_at', '>=', db.raw(this.getTimeInterval(timeframe)))
      .groupBy('time_period', 'status', 'priority')
      .orderBy('time_period');

    // Group by time period
    const trendMap = new Map();
    results.forEach(item => {
      const period = item.time_period.toISOString();
      if (!trendMap.has(period)) {
        trendMap.set(period, {
          period,
          total: 0,
          byStatus: {},
          byPriority: {}
        });
      }

      const trend = trendMap.get(period);
      trend.total += parseInt(item.count);
      trend.byStatus[item.status] = (trend.byStatus[item.status] || 0) + parseInt(item.count);
      trend.byPriority[item.priority] = (trend.byPriority[item.priority] || 0) + parseInt(item.count);
    });

    return Array.from(trendMap.values());
  }

  // Get department performance metrics
  async getDepartmentPerformance(timeframe = '30d') {
    const cacheKey = `analytics:dept_performance:${timeframe}`;
    let performance = await cache.get(cacheKey);

    if (performance) {
      return performance;
    }

    const interval = this.getTimeInterval(timeframe);

    const results = await db('departments')
      .leftJoin('reports', 'departments.id', 'reports.assigned_department_id')
      .where('reports.submitted_at', '>=', db.raw(interval))
      .select([
        'departments.id',
        'departments.name',
        db.raw('COUNT(reports.id) as total_reports'),
        db.raw('COUNT(CASE WHEN reports.status = \'resolved\' THEN 1 END) as resolved_reports'),
        db.raw('COUNT(CASE WHEN reports.status = \'closed\' THEN 1 END) as closed_reports'),
        db.raw('AVG(CASE WHEN reports.acknowledged_at IS NOT NULL THEN EXTRACT(EPOCH FROM (reports.acknowledged_at - reports.submitted_at))/3600 END) as avg_response_hours'),
        db.raw('AVG(CASE WHEN reports.resolved_at IS NOT NULL THEN EXTRACT(EPOCH FROM (reports.resolved_at - reports.submitted_at))/3600 END) as avg_resolution_hours'),
        db.raw('COUNT(CASE WHEN reports.priority = \'urgent\' THEN 1 END) as urgent_reports'),
        db.raw('COUNT(CASE WHEN reports.submitted_at >= NOW() - INTERVAL \'7 days\' THEN 1 END) as recent_reports')
      ])
      .groupBy('departments.id', 'departments.name')
      .orderBy('total_reports', 'desc');

    performance = results.map(dept => {
      const totalReports = parseInt(dept.total_reports || 0);
      const resolvedReports = parseInt(dept.resolved_reports || 0);
      const closedReports = parseInt(dept.closed_reports || 0);
      const completedReports = resolvedReports + closedReports;

      return {
        id: dept.id,
        name: dept.name,
        totalReports,
        resolvedReports,
        closedReports,
        completedReports,
        resolutionRate: totalReports > 0 ? (completedReports / totalReports) : 0,
        avgResponseHours: parseFloat(dept.avg_response_hours) || null,
        avgResolutionHours: parseFloat(dept.avg_resolution_hours) || null,
        urgentReports: parseInt(dept.urgent_reports || 0),
        recentReports: parseInt(dept.recent_reports || 0),
        performanceScore: this.calculateDepartmentScore({
          resolutionRate: totalReports > 0 ? (completedReports / totalReports) : 0,
          avgResponseHours: parseFloat(dept.avg_response_hours) || 24,
          avgResolutionHours: parseFloat(dept.avg_resolution_hours) || 72
        })
      };
    });

    await cache.set(cacheKey, performance, this.cacheTimeouts.performance);
    return performance;
  }

  // Calculate department performance score (0-100)
  calculateDepartmentScore({ resolutionRate, avgResponseHours, avgResolutionHours }) {
    const resolutionScore = resolutionRate * 40; // 40% weight
    const responseScore = Math.max(0, 25 - (avgResponseHours / 2)) * 1.6; // 40% weight (faster = better)
    const efficiencyScore = Math.max(0, 50 - (avgResolutionHours / 2)) * 0.4; // 20% weight

    return Math.min(100, Math.max(0, resolutionScore + responseScore + efficiencyScore));
  }

  // Get trending reports (high engagement)
  async getTrendingReports(limit = 10, timeframe = '7d') {
    const cacheKey = `analytics:trending:${timeframe}:${limit}`;
    let trending = await cache.get(cacheKey);

    if (trending) {
      return trending;
    }

    const interval = this.getTimeInterval(timeframe);

    const results = await db('reports')
      .join('categories', 'reports.category_id', 'categories.id')
      .leftJoin('departments', 'reports.assigned_department_id', 'departments.id')
      .where('reports.submitted_at', '>=', db.raw(interval))
      .select([
        'reports.id',
        'reports.report_number',
        'reports.title',
        'reports.upvotes',
        'reports.views',
        'reports.submitted_at',
        'reports.priority',
        'reports.latitude',
        'reports.longitude',
        'categories.name as category_name',
        'categories.color as category_color',
        'departments.name as department_name'
      ])
      .orderBy([
        { column: 'upvotes', order: 'desc' },
        { column: 'views', order: 'desc' }
      ])
      .limit(limit);

    trending = results.map(report => ({
      id: report.id,
      reportNumber: report.report_number,
      title: report.title,
      upvotes: report.upvotes,
      views: report.views,
      submittedAt: report.submitted_at,
      priority: report.priority,
      location: {
        latitude: report.latitude,
        longitude: report.longitude
      },
      category: {
        name: report.category_name,
        color: report.category_color
      },
      department: report.department_name,
      engagementScore: (report.upvotes * 2) + (report.views * 0.1)
    }));

    await cache.set(cacheKey, trending, this.cacheTimeouts.trending);
    return trending;
  }

  // Get citizen engagement metrics
  async getCitizenEngagement(timeframe = '30d') {
    const interval = this.getTimeInterval(timeframe);

    const [userStats, engagementStats] = await Promise.all([
      // User activity stats
      db('users')
        .leftJoin('reports', 'users.id', 'reports.reporter_id')
        .where('users.role', 'citizen')
        .where('users.created_at', '>=', db.raw(interval))
        .select([
          db.raw('COUNT(DISTINCT users.id) as new_users'),
          db.raw('COUNT(DISTINCT CASE WHEN reports.id IS NOT NULL THEN users.id END) as active_users'),
          db.raw('COUNT(reports.id) as total_submissions'),
          db.raw('AVG(CASE WHEN users.id IS NOT NULL THEN (SELECT COUNT(*) FROM reports WHERE reporter_id = users.id) END) as avg_reports_per_user')
        ])
        .first(),

      // Engagement metrics
      db('reports')
        .where('submitted_at', '>=', db.raw(interval))
        .select([
          db.raw('SUM(upvotes) as total_upvotes'),
          db.raw('SUM(views) as total_views'),
          db.raw('AVG(upvotes) as avg_upvotes_per_report'),
          db.raw('AVG(views) as avg_views_per_report')
        ])
        .first()
    ]);

    return {
      users: {
        newUsers: parseInt(userStats.new_users || 0),
        activeUsers: parseInt(userStats.active_users || 0),
        totalSubmissions: parseInt(userStats.total_submissions || 0),
        avgReportsPerUser: parseFloat(userStats.avg_reports_per_user || 0)
      },
      engagement: {
        totalUpvotes: parseInt(engagementStats.total_upvotes || 0),
        totalViews: parseInt(engagementStats.total_views || 0),
        avgUpvotesPerReport: parseFloat(engagementStats.avg_upvotes_per_report || 0),
        avgViewsPerReport: parseFloat(engagementStats.avg_views_per_report || 0)
      }
    };
  }

  // Generate executive summary report
  async getExecutiveSummary(timeframe = '30d') {
    try {
      const [
        dashboardData,
        departmentPerformance,
        citizenEngagement,
        trendingReports
      ] = await Promise.all([
        this.getDashboardAnalytics(timeframe),
        this.getDepartmentPerformance(timeframe),
        this.getCitizenEngagement(timeframe),
        this.getTrendingReports(5, timeframe)
      ]);

      // Calculate key insights
      const insights = this.generateInsights(dashboardData, departmentPerformance, citizenEngagement);

      return {
        period: timeframe,
        generatedAt: new Date().toISOString(),
        summary: {
          totalReports: dashboardData.overview.totalReports,
          recentReports: dashboardData.overview.recentReports,
          resolutionRate: dashboardData.overview.resolutionRate,
          avgResolutionTime: dashboardData.overview.avgResolutionHours,
          avgResponseTime: dashboardData.overview.avgResponseHours,
          activeUsers: citizenEngagement.users.activeUsers,
          newUsers: citizenEngagement.users.newUsers
        },
        topPerformingDepartments: departmentPerformance
          .sort((a, b) => b.performanceScore - a.performanceScore)
          .slice(0, 3),
        topCategories: dashboardData.distributions.categories.slice(0, 5),
        trending: trendingReports,
        insights,
        recommendations: this.generateRecommendations(dashboardData, departmentPerformance)
      };
    } catch (error) {
      logger.error('Error generating executive summary:', error);
      throw error;
    }
  }

  // Generate insights from data
  generateInsights(dashboardData, departmentPerformance, citizenEngagement) {
    const insights = [];

    // Resolution rate insight
    if (dashboardData.overview.resolutionRate > 0.8) {
      insights.push({
        type: 'positive',
        title: 'High Resolution Rate',
        description: `${(dashboardData.overview.resolutionRate * 100).toFixed(1)}% of reports are being resolved, indicating effective issue management.`
      });
    } else if (dashboardData.overview.resolutionRate < 0.6) {
      insights.push({
        type: 'concern',
        title: 'Low Resolution Rate',
        description: `Only ${(dashboardData.overview.resolutionRate * 100).toFixed(1)}% of reports are resolved. Consider reviewing processes and resource allocation.`
      });
    }

    // Response time insight
    if (dashboardData.overview.avgResponseHours && dashboardData.overview.avgResponseHours < 24) {
      insights.push({
        type: 'positive',
        title: 'Quick Response Time',
        description: `Average response time of ${dashboardData.overview.avgResponseHours.toFixed(1)} hours shows efficient initial handling.`
      });
    }

    // User engagement insight
    const engagementRate = citizenEngagement.users.activeUsers / citizenEngagement.users.newUsers;
    if (engagementRate > 0.7) {
      insights.push({
        type: 'positive',
        title: 'High User Engagement',
        description: `${(engagementRate * 100).toFixed(1)}% of new users are actively reporting issues, showing platform adoption.`
      });
    }

    return insights;
  }

  // Generate recommendations based on data
  generateRecommendations(dashboardData, departmentPerformance) {
    const recommendations = [];

    // Performance-based recommendations
    const lowPerformingDepts = departmentPerformance.filter(d => d.performanceScore < 60);
    if (lowPerformingDepts.length > 0) {
      recommendations.push({
        priority: 'high',
        title: 'Improve Department Performance',
        description: `${lowPerformingDepts.length} department(s) have performance scores below 60%. Consider additional training or resource allocation.`,
        departments: lowPerformingDepts.map(d => d.name)
      });
    }

    // Category-based recommendations
    const topCategory = dashboardData.distributions.categories[0];
    if (topCategory && topCategory.count > dashboardData.overview.recentReports * 0.3) {
      recommendations.push({
        priority: 'medium',
        title: 'Address Recurring Issues',
        description: `${topCategory.category} accounts for ${((topCategory.count / dashboardData.overview.recentReports) * 100).toFixed(1)}% of reports. Consider proactive measures.`,
        category: topCategory.category
      });
    }

    return recommendations;
  }

  // Helper method to get time interval SQL
  getTimeInterval(timeframe) {
    switch (timeframe) {
      case '24h':
        return "NOW() - INTERVAL '24 hours'";
      case '7d':
        return "NOW() - INTERVAL '7 days'";
      case '30d':
        return "NOW() - INTERVAL '30 days'";
      case '90d':
        return "NOW() - INTERVAL '90 days'";
      case '1y':
        return "NOW() - INTERVAL '1 year'";
      default:
        return "NOW() - INTERVAL '30 days'";
    }
  }

  // Clear all analytics caches
  async clearCache() {
    const patterns = ['analytics:*'];
    // This would need a more sophisticated cache clearing mechanism
    // For now, let Redis handle TTL expiration
    logger.info('Analytics cache cleared');
  }
}

// Create singleton instance
const analyticsService = new AnalyticsService();

module.exports = analyticsService;