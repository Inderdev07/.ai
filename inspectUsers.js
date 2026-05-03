const { db } = require('./src/db');
(async () => {
  try {
    const users = await db('users').select('*');
    console.log(JSON.stringify(users, null, 2));
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
