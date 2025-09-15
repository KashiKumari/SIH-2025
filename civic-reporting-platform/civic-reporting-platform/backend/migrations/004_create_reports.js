/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.schema.createTable('reports', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('report_number').unique().notNullable(); // Human-readable report ID
    table.uuid('reporter_id').notNullable();
    table.uuid('category_id').notNullable();
    table.uuid('assigned_department_id').nullable();
    table.uuid('assigned_to_user_id').nullable();
    
    // Content
    table.string('title').notNullable();
    table.text('description').notNullable();
    table.json('voice_transcription').nullable(); // Voice-to-text data
    
    // Location
    table.decimal('latitude', 10, 8).notNullable();
    table.decimal('longitude', 11, 8).notNullable();
    table.string('address').nullable();
    table.json('location_metadata').nullable(); // Additional location data
    
    // Status and Priority
    table.enum('status', [
      'submitted',
      'acknowledged', 
      'in_progress',
      'pending_review',
      'resolved',
      'closed',
      'duplicate',
      'invalid'
    ]).defaultTo('submitted');
    
    table.enum('priority', ['low', 'medium', 'high', 'urgent']).defaultTo('medium');
    table.enum('visibility', ['public', 'private']).defaultTo('public');
    
    // Timestamps
    table.timestamp('submitted_at').defaultTo(knex.fn.now());
    table.timestamp('acknowledged_at').nullable();
    table.timestamp('in_progress_at').nullable();
    table.timestamp('resolved_at').nullable();
    table.timestamp('closed_at').nullable();
    table.timestamp('due_date').nullable();
    
    // Additional metadata
    table.json('metadata').nullable(); // Flexible field for additional data
    table.integer('upvotes').defaultTo(0);
    table.integer('views').defaultTo(0);
    
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Foreign keys
    table.foreign('reporter_id').references('id').inTable('users');
    table.foreign('category_id').references('id').inTable('categories');
    table.foreign('assigned_department_id').references('id').inTable('departments');
    table.foreign('assigned_to_user_id').references('id').inTable('users');
    
    // Indexes
    table.index(['report_number']);
    table.index(['reporter_id']);
    table.index(['status']);
    table.index(['priority']);
    table.index(['submitted_at']);
    table.index(['assigned_department_id']);
    table.index(['category_id']);
    table.index(['latitude', 'longitude']); // Geospatial index
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTableIfExists('reports');
};