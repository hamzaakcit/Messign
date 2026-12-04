ALTER TABLE engage.reel_video_jobs
  DROP CONSTRAINT reel_video_jobs_profile_check,
  DROP CONSTRAINT reel_video_jobs_seconds_check,
  ADD CONSTRAINT reel_video_jobs_profile_duration_check CHECK (
    (profile, seconds) IN (('fast', 6), ('studio', 8), ('extended_15', 15), ('extended_30', 30))
  );
