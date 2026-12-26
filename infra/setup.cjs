const {writeFileSync}=require("node:fs");
const {randomBytes}=require("node:crypto");
const keys=["SA_PASSWORD","APP_PASSWORD","MONGO_ROOT_PASSWORD","MONGO_PASSWORD","JWT_SECRET"];
const values=keys.map(k=>k+"=Aa9_"+randomBytes(32).toString("hex"));
writeFileSync(".env.v2",values.join("\n")+"\n",{flag:"wx",mode:0o600});
console.log("Created private .env.v2 for local Compose");
