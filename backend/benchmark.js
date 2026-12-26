const db = require("./config/db");
async function run() {
  if (db.sqlConfig.database !== "EsportsV2_Test" || db.sqlConfig.server!=="127.0.0.1")
    throw Error("Use local test database");
  const pool = await db.connectSQL();
  if(!await db.connectMongo()) throw Error("Mongo unavailable");
  const col=db.getMongoDb().collection("match_stats");
  const {recordset:[sample]}=await pool.request().query(
    "SELECT TOP 1 SeasonID,MatchID,(SELECT COUNT(*) FROM Matches) AS n FROM Matches WHERE Revision>0 ORDER BY CreatedAt DESC");
  console.log("Matches",sample.n,"Documents",await col.countDocuments());
  const queries={
    match:()=>pool.request().input("id",sample.MatchID).query("SELECT * FROM Matches WHERE MatchID=@id"),
    standings:()=>pool.request().input("s",sample.SeasonID).query("SELECT * FROM vw_TeamStandings WHERE SeasonID=@s"),
    mongo:()=>col.findOne({match_id:sample.MatchID}),
  };
  for(const [name,query] of Object.entries(queries)){
    await query();
    const times=[];
    for(let i=0;i<30;i++){
      const start=performance.now();
      await query();
      times.push(performance.now()-start);
    }
    times.sort((a,b)=>a-b);
    console.log(name,"ms median",((times[14]+times[15])/2).toFixed(3),"p95",times[28].toFixed(3));
  }
  const plan=await col.find({match_id:sample.MatchID}).explain("executionStats");
  console.log("keys/docs",plan.executionStats.totalKeysExamined,plan.executionStats.totalDocsExamined);
}
run().finally(db.close);
