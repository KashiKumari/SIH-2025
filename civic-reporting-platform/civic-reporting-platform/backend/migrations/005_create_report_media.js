/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.schema.createTable('report_media', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('report_id').notNullable();
    table.string('filename').notNullable();
    table.string('original_filename').notNullable();
    table.string('file_path').notNullable();
    table.string('file_url').nullable(); // CDN or S3 URL
    table.string('thumbnail_url').nullable(); // Thumbnail for images/videos
    table.enum('media_type', ['image', 'video', 'document']).notNullable();
    table.string('mime_type').notNullable();
    table.bigInteger('file_size').notNullable(); // Size in bytes
    table.json('metadata').nullable(); // EXIF data, video duration, etc.
    table.integer('width').nullable(); // For images/videos
    table.integer('height').nullable(); // For images/videos
    table.integer('duration').nullable(); // For videos in seconds
    table.boolean('is_primary').defaultTo(false); // Main image for the report
    table.enum('status', ['uploading', 'processing', 'ready', 'failed']).defaultTo('uploading');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Foreign key
    table.foreign('report_id').references('id').inTable('reports').onDelete('CASCADE');
    
    // Indexes
    table.index(['report_id']);
    table.index(['media_type']);
    table.index(['status']);
    table.index(['is_primary']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTableIfExists('report_media');
};