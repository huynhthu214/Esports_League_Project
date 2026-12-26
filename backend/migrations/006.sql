CREATE OR ALTER PROCEDURE sp_TransferPlayer
    @PlayerID    VARCHAR(10),
    @FromTeamID  VARCHAR(10),
    @ToTeamID    VARCHAR(10),
    @SeasonID    VARCHAR(10),
    @TransferFee DECIMAL(15,2) = 0,
    @Reason      NVARCHAR(200) = NULL,
    @ApprovedBy  NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    -- REPEATABLE READ: đảm bảo data đọc lần 1 = lần 2, ngăn Phantom Read
    -- Lý do không dùng READ COMMITTED: quá lỏng, data thay đổi giữa 2 lần đọc
    -- Lý do không dùng SERIALIZABLE: quá chặt, giảm performance không cần thiết
    SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
    BEGIN TRANSACTION;
    BEGIN TRY
        IF @TransferFee<0 OR NOT EXISTS (
          SELECT 1 FROM Seasons WITH(UPDLOCK,HOLDLOCK) WHERE SeasonID=@SeasonID
          AND Status IN ('UPCOMING','ACTIVE') AND EndDate>=CAST(sysutcdatetime() AS date))
          OR NOT EXISTS(SELECT 1 FROM SeasonTeams WHERE SeasonID=@SeasonID AND TeamID=@FromTeamID AND Status='ACTIVE')
          THROW 51004,'Season or team unavailable',1;
        IF EXISTS (SELECT 1 FROM Matches m JOIN Outbox o ON m.MatchID=o.MatchID AND m.Revision=o.Revision
          CROSS APPLY OPENJSON(o.Payload,'$.teams') WITH(players nvarchar(max) AS JSON) t
          CROSS APPLY OPENJSON(t.players) WITH(player_id varchar(10)) p
          WHERE m.SeasonID=@SeasonID AND p.player_id=@PlayerID AND m.WinnerTeamID IS NOT NULL
          AND CAST(m.MatchDate AS date)>=CAST(sysutcdatetime() AS date))
          THROW 51005,'Transfer conflicts with recorded appearance',1;
        -- Bước 1: Validate
        IF @FromTeamID = @ToTeamID
        BEGIN
            RAISERROR(N'❌ FromTeamID và ToTeamID không được trùng nhau.', 16, 1);
            RETURN;
        END

        -- Bước 2: Kiểm tra tuyển thủ đang ACTIVE ở đội cũ
        IF NOT EXISTS (
            SELECT 1 FROM Rosters WITH (UPDLOCK,HOLDLOCK)
            WHERE PlayerID = @PlayerID AND TeamID = @FromTeamID
              AND SeasonID = @SeasonID AND Status = 'ACTIVE'
        )
        BEGIN
            RAISERROR(N'❌ Tuyển thủ không thuộc đội cũ hoặc không ACTIVE.', 16, 1);
            RETURN;
        END

        -- Bước 3: Kiểm tra đội mới còn chỗ (UPDLOCK + HOLDLOCK tránh race condition)
        DECLARE @CurrentCount INT;
        SELECT @CurrentCount = COUNT(*)
        FROM Rosters WITH (UPDLOCK, HOLDLOCK)
        WHERE TeamID = @ToTeamID AND SeasonID = @SeasonID AND Status = 'ACTIVE';

        IF @CurrentCount >= 10
        BEGIN
            RAISERROR(N'❌ Đội mới đã đủ 10 tuyển thủ.', 16, 1);
            RETURN;
        END

        -- Bước 4: Kiểm tra đội mới đã đăng ký mùa
        IF NOT EXISTS (
            SELECT 1 FROM SeasonTeams
            WHERE SeasonID = @SeasonID AND TeamID = @ToTeamID AND Status = 'ACTIVE'
        )
        BEGIN
            RAISERROR(N'❌ Đội mới chưa đăng ký tham gia mùa giải này.', 16, 1);
            RETURN;
        END

        -- Bước 5: Cập nhật đội cũ → TRANSFERRED_OUT
        UPDATE Rosters
        SET Status = 'TRANSFERRED_OUT', LeaveDate = CAST(GETUTCDATE() AS DATE)
        WHERE PlayerID = @PlayerID AND TeamID = @FromTeamID
          AND SeasonID = @SeasonID AND Status = 'ACTIVE';

        -- Bước 6: Thêm vào đội mới
        INSERT INTO Rosters (PlayerID, TeamID, SeasonID, JoinDate, Status)
        VALUES (@PlayerID, @ToTeamID, @SeasonID, CAST(GETUTCDATE() AS DATE), 'ACTIVE');

        -- Bước 7: Ghi log
        INSERT INTO TransferHistory (PlayerID, FromTeamID, ToTeamID, SeasonID, TransferFee, Reason, ApprovedBy)
        VALUES (@PlayerID, @FromTeamID, @ToTeamID, @SeasonID, @TransferFee, @Reason, @ApprovedBy);

        -- Bước 8: COMMIT
        COMMIT TRANSACTION;

        SELECT
            p.Nickname   AS TuyenThu,
            ft.TeamName  AS DoiCu,
            tt.TeamName  AS DoiMoi,
            s.SeasonName AS MuaGiai,
            @TransferFee AS PhiChuyenNhuong,
            GETUTCDATE()    AS ThoiGian,
            N'✅ THÀNH CÔNG' AS TrangThai
        FROM Players p
        JOIN Teams ft  ON ft.TeamID  = @FromTeamID
        JOIN Teams tt  ON tt.TeamID  = @ToTeamID
        JOIN Seasons s ON s.SeasonID = @SeasonID
        WHERE p.PlayerID = @PlayerID;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        DECLARE @ErrMsg  NVARCHAR(2048) = ERROR_MESSAGE();
        DECLARE @ErrSev  INT            = ERROR_SEVERITY();
        RAISERROR(@ErrMsg, @ErrSev, 1);
    END CATCH;
END;

GO
