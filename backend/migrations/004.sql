ALTER TABLE AuditLog ADD Reason nvarchar(200);
GO
CREATE OR ALTER VIEW ExpectedStandings AS
SELECT st.SeasonID,st.TeamID,
 SUM(CASE WHEN m.WinnerTeamID=st.TeamID THEN 1 ELSE 0 END) Wins,
 SUM(CASE WHEN m.WinnerTeamID<>st.TeamID THEN 1 ELSE 0 END) Losses,
 SUM(CASE WHEN m.Team1ID=st.TeamID THEN m.Team1Score-m.Team2Score
          WHEN m.Team2ID=st.TeamID THEN m.Team2Score-m.Team1Score ELSE 0 END) GoalDiff
FROM SeasonTeams st LEFT JOIN Matches m ON m.SeasonID=st.SeasonID
 AND st.TeamID IN(m.Team1ID,m.Team2ID) AND m.WinnerTeamID IS NOT NULL
GROUP BY st.SeasonID,st.TeamID;
GO
CREATE OR ALTER PROCEDURE RebuildStandings @season varchar(10) AS
BEGIN
 SET NOCOUNT ON;
 INSERT TeamStandings(SeasonID,TeamID)
 SELECT SeasonID,TeamID FROM SeasonTeams st WHERE SeasonID=@season AND NOT EXISTS
 (SELECT 1 FROM TeamStandings t WITH(UPDLOCK,HOLDLOCK) WHERE t.SeasonID=@season AND t.TeamID=st.TeamID);
 UPDATE t SET Wins=e.Wins,Losses=e.Losses,GoalDiff=e.GoalDiff,Points=3*e.Wins,
 WinRate=COALESCE(100.0*e.Wins/NULLIF(e.Wins+e.Losses,0),0),LastUpdated=sysutcdatetime()
 FROM TeamStandings t JOIN ExpectedStandings e ON t.SeasonID=e.SeasonID AND t.TeamID=e.TeamID
 WHERE t.SeasonID=@season;
END;
