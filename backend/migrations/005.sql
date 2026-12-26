CREATE OR ALTER PROCEDURE sp_RegisterTeamToSeason
    @TeamID     VARCHAR(10),
    @SeasonID   VARCHAR(10),
    @PlayerList NVARCHAR(MAX)  -- JSON: '["P001","P002","P003","P004","P005"]'
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRANSACTION;
    BEGIN TRY
        IF NOT EXISTS (SELECT 1 FROM Seasons WITH (UPDLOCK,HOLDLOCK) WHERE SeasonID = @SeasonID AND Status IN ('UPCOMING','ACTIVE'))
        BEGIN
            RAISERROR(N'❌ Mùa giải không tồn tại hoặc đã kết thúc.', 16, 1);
            RETURN;
        END

        IF NOT EXISTS (SELECT 1 FROM Teams WHERE TeamID = @TeamID AND IsActive = 1)
        BEGIN
            RAISERROR(N'❌ Đội tuyển không tồn tại.', 16, 1);
            RETURN;
        END

        IF NOT EXISTS(SELECT 1 FROM SeasonTeams WHERE SeasonID=@SeasonID AND TeamID=@TeamID AND Status='ACTIVE')
          THROW 51002,'Team not registered',1;
        IF (SELECT COUNT(*) FROM OPENJSON(@PlayerList)) NOT BETWEEN 5 AND 10
          OR (SELECT COUNT(DISTINCT value) FROM OPENJSON(@PlayerList))<>(SELECT COUNT(*) FROM OPENJSON(@PlayerList))
          OR EXISTS(SELECT 1 FROM OPENJSON(@PlayerList) j LEFT JOIN Players p ON p.PlayerID=j.value
            WHERE p.PlayerID IS NULL OR p.IsActive=0)
          OR EXISTS(SELECT 1 FROM Rosters r JOIN OPENJSON(@PlayerList) j ON r.PlayerID=j.value
            WHERE r.SeasonID=@SeasonID AND (r.TeamID=@TeamID OR r.Status='ACTIVE'))
          OR (SELECT COUNT(*) FROM Rosters WHERE SeasonID=@SeasonID AND TeamID=@TeamID AND Status='ACTIVE')
               +(SELECT COUNT(*) FROM OPENJSON(@PlayerList))>10
          THROW 51003,'Invalid roster',1;

        INSERT INTO Rosters (PlayerID, TeamID, SeasonID, JoinDate, Status)
        SELECT value, @TeamID, @SeasonID, CAST(GETDATE() AS DATE), 'ACTIVE'
        FROM OPENJSON(@PlayerList)
        WHERE value NOT IN (
            SELECT PlayerID FROM Rosters WHERE TeamID = @TeamID AND SeasonID = @SeasonID
        );

        COMMIT TRANSACTION;

        SELECT
            t.TeamName   AS DoiTuyen,
            s.SeasonName AS MuaGiai,
            COUNT(r.PlayerID) AS SoTuyenThu,
            N'✅ Đăng ký thành công' AS TrangThai
        FROM Teams t
        CROSS JOIN Seasons s
        JOIN Rosters r ON r.TeamID = @TeamID AND r.SeasonID = @SeasonID AND r.Status = 'ACTIVE'
        WHERE t.TeamID = @TeamID AND s.SeasonID = @SeasonID
        GROUP BY t.TeamName, s.SeasonName;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        DECLARE @ErrMsg2 NVARCHAR(2048) = ERROR_MESSAGE();
        DECLARE @ErrSev2 INT            = ERROR_SEVERITY();
        RAISERROR(@ErrMsg2, @ErrSev2, 1);
    END CATCH;
END;

GO
