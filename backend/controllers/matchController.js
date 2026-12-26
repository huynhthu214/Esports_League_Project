// backend/controllers/matchController.js
// ✅ FIX: Bỏ cột m.Stage (không tồn tại trong bảng Matches)
// Thay bằng m.Format để hiển thị định dạng (BO3/BO5)

const { sql, getPool, getMongoDb } = require("../config/db");
exports.submitMatchResult = require("../services/results").submit;

exports.getMatchSchedule = async (req, res) => {
  const { seasonId } = req.query;
  if (!seasonId) return res.status(400).json({ message: "Thiếu seasonId." });

  try {
    const result = await getPool()
      .request()
      .input("sid", sql.VarChar(10), seasonId).query(`
        SELECT
            m.MatchID, m.Revision, m.Team1ID, m.Team2ID,
            m.MatchDate,
            m.Format,
            m.Venue,
            t1.TeamName  AS Team1Name,
            t1.ShortName AS Team1Short,
            t2.TeamName  AS Team2Name,
            t2.ShortName AS Team2Short,
            s.SeasonName
        FROM Matches m
        JOIN Teams   t1 ON t1.TeamID  = m.Team1ID
        JOIN Teams   t2 ON t2.TeamID  = m.Team2ID
        JOIN Seasons s  ON s.SeasonID = m.SeasonID
        WHERE m.SeasonID      = @sid
          AND m.WinnerTeamID IS NULL
        ORDER BY m.MatchDate ASC
      `);
    res.json({ data: result.recordset, seasonId });
  } catch (err) {
    console.error("getMatchSchedule:", err.message);
    res.status(500).json({ message: "Lỗi khi lấy lịch thi đấu." });
  }
};

// ================================================================
// LỊCH SỬ TRẬN ĐẤU — các trận đã có kết quả
// GET /api/admin/matches/history?seasonId=SS2025&limit=20
// ✅ FIX: Bỏ m.Stage → dùng m.Format, thêm m.Venue
// ================================================================
exports.getMatchHistory = async (req, res) => {
  const { seasonId, limit = 20 } = req.query;
  if (!seasonId) return res.status(400).json({ message: "Thiếu seasonId." });

  const safeLimit = Math.min(parseInt(limit) || 20, 100);

  try {
    const result = await getPool()
      .request()
      .input("sid", sql.VarChar(10), seasonId).query(`
        SELECT TOP (${safeLimit})
            m.MatchID, m.Revision, m.Team1ID, m.Team2ID,
            m.MatchDate,
            m.Format,
            m.Venue,
            m.Team1Score,
            m.Team2Score,
            m.DurationMinutes,
            t1.TeamName  AS Team1Name,
            t1.ShortName AS Team1Short,
            t2.TeamName  AS Team2Name,
            t2.ShortName AS Team2Short,
            tw.TeamName  AS WinnerName,
            tw.ShortName AS WinnerShort,
            p.Nickname   AS MVPNickname,
            s.SeasonName
        FROM Matches m
        JOIN Teams   t1 ON t1.TeamID  = m.Team1ID
        JOIN Teams   t2 ON t2.TeamID  = m.Team2ID
        JOIN Seasons s  ON s.SeasonID = m.SeasonID
        LEFT JOIN Teams   tw ON tw.TeamID   = m.WinnerTeamID
        LEFT JOIN Players p  ON p.PlayerID  = m.MVPPlayerID
        WHERE m.SeasonID       = @sid
          AND m.WinnerTeamID IS NOT NULL
        ORDER BY m.MatchDate DESC
      `);
    res.json({ data: result.recordset, seasonId });
  } catch (err) {
    console.error("getMatchHistory:", err.message);
    res.status(500).json({ message: "Lỗi khi lấy lịch sử trận đấu." });
  }
};

// ================================================================
// CHI TIẾT TRẬN ĐẤU — lấy thêm stats từ MongoDB
// GET /api/admin/matches/:matchId/detail
// ✅ FIX: Bỏ m.Stage → dùng m.Format, m.Venue
// ================================================================
exports.getMatchDetail = async (req, res) => {
  const { matchId } = req.params;
  try {
    const sqlResult = await getPool()
      .request()
      .input("mid", sql.VarChar(20), matchId).query(`
        SELECT
            m.MatchID, m.Revision, m.Team1ID, m.Team2ID,
            m.MatchDate,
            m.Format,
            m.Venue,
            m.Team1Score,
            m.Team2Score,
            m.DurationMinutes,
            m.SeasonID, m.WinnerTeamID,
            t1.TeamName  AS Team1Name,
            t1.ShortName AS Team1Short,
            t2.TeamName  AS Team2Name,
            t2.ShortName AS Team2Short,
            tw.ShortName AS WinnerShort,
            p.Nickname   AS MVPNickname
        FROM Matches m
        JOIN Teams   t1 ON t1.TeamID  = m.Team1ID
        JOIN Teams   t2 ON t2.TeamID  = m.Team2ID
        LEFT JOIN Teams   tw ON tw.TeamID  = m.WinnerTeamID
        LEFT JOIN Players p  ON p.PlayerID = m.MVPPlayerID
        WHERE m.MatchID = @mid
      `);

    if (!sqlResult.recordset.length) {
      return res.status(404).json({ message: "Không tìm thấy trận đấu." });
    }

    const match = sqlResult.recordset[0];

    let mongoStats = null;
    try {
      mongoStats = await getMongoDb().collection("match_stats")
        .findOne({match_id:match.MatchID,revision:match.Revision,cancelled:{$ne:true}});
    } catch { /* SQL remains available */ }
    const teams=[1,2].map(n=>{
      const team_id=match["Team"+n+"ID"];
      return {team_id, score:match["Team"+n+"Score"],
        result:!match.WinnerTeamID?"SCHEDULED":match.WinnerTeamID===team_id?"WIN":"LOSS",
        players:mongoStats?.teams?.find(t=>t.team_id===team_id)?.players||[]};
    });
    res.json({data:{...match,teams,match_id:match.MatchID,season_id:match.SeasonID,
      match_date:match.MatchDate,format:match.Format,venue:match.Venue,
      games:mongoStats?.games||[],analyticsAvailable:Boolean(mongoStats)}});
  } catch (err) {
    console.error("getMatchDetail:", err.message);
    res.status(500).json({ message: "Lỗi khi lấy chi tiết trận đấu." });
  }
};
