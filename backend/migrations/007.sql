ALTER TABLE Seasons ADD RegistrationEnd date NULL, ArchivedAt datetime2 NULL;
ALTER TABLE Matches ADD Stage varchar(12) NOT NULL DEFAULT 'league', RoundNo int NULL, Slot int NULL;
GO
CREATE UNIQUE INDEX IX_PlayoffSlot ON Matches(SeasonID,RoundNo,Slot) WHERE Stage='playoff';
ALTER TABLE Outbox ADD LastAttempt datetime2 NULL, ErrorSummary varchar(80) NULL;
CREATE INDEX IX_OutboxCreated ON Outbox(CreatedAt DESC) INCLUDE(State,Finished);
