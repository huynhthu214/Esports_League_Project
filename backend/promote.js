require("dotenv").config({ quiet: true });
const { connectSQL, close } = require("./config/db");
async function promote() {
  const [name, role] = process.argv.slice(2);
  if (
    !/^[\w.-]{3,50}$/.test(name || "") ||
    !["ADMIN", "ANALYST", "FAN", "COACH"].includes(role)
  )
    throw Error();
  const pool = await connectSQL();
  const result = await pool.request().input("name", name).input("role", role)
    .query(`
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    UPDATE Users SET Role=@role WHERE Username=@name;
    IF @@ROWCOUNT<>1 THROW 51006,'Unknown user',1;
    INSERT AuditLog(Action,Resource,Reason) VALUES('operator.role',@name,@role);
    COMMIT;`);
  console.log("Role assigned", role);
}
promote()
  .catch(() => {
    console.error("Check user, role and operator permissions");
    process.exitCode = 1;
  })
  .finally(close);
