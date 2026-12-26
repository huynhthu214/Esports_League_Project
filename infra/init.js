db.getSiblingDB("EsportsV2").createUser({
  user:"hub_app",pwd:process.env.MONGO_PASSWORD,
  roles:[{role:"readWrite",db:"EsportsV2"}]
});
