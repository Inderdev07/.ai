const knex = require('knex');
const config = require('../knexfile');
const db = knex(config);

async function initDb() {
  const hasUsers = await db.schema.hasTable('users');
  if (!hasUsers) {
    await db.schema.createTable('users', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable();
      table.string('email').notNullable().unique();
      table.string('password_hash').notNullable();
      table.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  const hasProjects = await db.schema.hasTable('projects');
  if (!hasProjects) {
    await db.schema.createTable('projects', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable();
      table.text('description');
      table.integer('owner_id').unsigned().notNullable();
      table.timestamp('created_at').defaultTo(db.fn.now());
      table.foreign('owner_id').references('users.id').onDelete('CASCADE');
    });
  }

  const hasProjectMembers = await db.schema.hasTable('project_members');
  if (!hasProjectMembers) {
    await db.schema.createTable('project_members', (table) => {
      table.increments('id').primary();
      table.integer('project_id').unsigned().notNullable();
      table.integer('user_id').unsigned().notNullable();
      table.string('role').notNullable().defaultTo('member');
      table.unique(['project_id', 'user_id']);
      table.foreign('project_id').references('projects.id').onDelete('CASCADE');
      table.foreign('user_id').references('users.id').onDelete('CASCADE');
    });
  }

  const hasTasks = await db.schema.hasTable('tasks');
  if (!hasTasks) {
    await db.schema.createTable('tasks', (table) => {
      table.increments('id').primary();
      table.string('title').notNullable();
      table.text('description');
      table.integer('project_id').unsigned().notNullable();
      table.integer('assignee_id').unsigned();
      table.string('status').notNullable().defaultTo('todo');
      table.date('due_date');
      table.integer('created_by').unsigned().notNullable();
      table.timestamp('created_at').defaultTo(db.fn.now());
      table.timestamp('updated_at').defaultTo(db.fn.now());
      table.foreign('project_id').references('projects.id').onDelete('CASCADE');
      table.foreign('assignee_id').references('users.id').onDelete('SET NULL');
      table.foreign('created_by').references('users.id').onDelete('CASCADE');
    });
  }
}

module.exports = { db, initDb };
