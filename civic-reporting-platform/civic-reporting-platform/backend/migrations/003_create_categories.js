/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.schema.createTable('categories', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name').notNullable();
    table.string('description').nullable();
    table.string('icon').nullable(); // Icon identifier for UI
    table.string('color').nullable(); // Color code for UI
    table.uuid('default_department_id').nullable();
    table.integer('priority_level').defaultTo(1); // 1=low, 2=medium, 3=high, 4=urgent
    table.integer('estimated_resolution_hours').nullable();
    table.json('routing_rules').nullable(); // Rules for automated routing
    table.enum('status', ['active', 'inactive']).defaultTo('active');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Foreign key
    table.foreign('default_department_id').references('id').inTable('departments');
    
    // Indexes
    table.index(['name']);
    table.index(['status']);
    table.index(['priority_level']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTableIfExists('categories');
};