const EmployeeModel  = require('../models/employee.model');
const AttendanceModel = require('../models/attendance.model');
const DSRModel        = require('../models/dsr.model');
const LeaveModel      = require('../models/leave.model');
const TaskModel       = require('../models/task.model');
const HolidayModel    = require('../models/holiday.model');

/**
 * Runs every model's createTable() in dependency order.
 *
 * All statements use CREATE TABLE IF NOT EXISTS so this is safe
 * to call on every server start — it is idempotent.
 *
 * To add a new table in the future:
 *   1. Create models/something.model.js with a createTable() export
 *   2. Import it here and add it to the list below
 */
const runMigrations = async () => {
  console.log('⏳ Running migrations...');

  // employees must come first — all other tables reference it
  await EmployeeModel.createTable();
  console.log('  ✅ employees');

  await AttendanceModel.createTable();
  console.log('  ✅ attendance');

  await DSRModel.createTable();
  console.log('  ✅ dsr');

  await LeaveModel.createTable();
  console.log('  ✅ leaves');

  await TaskModel.createTable();
  console.log('  ✅ tasks');

  await HolidayModel.createTable();
  console.log('  ✅ holidays');

  console.log('✅ All migrations complete.\n');
};

module.exports = { runMigrations };
