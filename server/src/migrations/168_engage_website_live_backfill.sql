-- Test mode is now enforced: a website in test mode shows its pop-ups only to an enrolled test browser and holds its
-- push campaigns. Until now nothing read `mode`, every website started in test mode and no screen could change it, so
-- each website that works today would go quiet. Those are set to live here, which changes nothing for their visitors.
--
-- Only websites that serve visitors at this moment qualify: turned on, with a domain proof that is still current. One
-- whose proof has lapsed shows nothing today, so it stays in test mode and its owner takes it live after proving the
-- domain again. Websites added, or turned on again, later start in test mode as before.
--
-- Apply this before the server that enforces test mode is deployed. The earlier server ignores `mode`.
UPDATE engage.website_installations
   SET mode = 'live', updated_at = now()
 WHERE mode = 'test'
   AND status = 'active'
   AND verification_status = 'verified'
   AND verification_expires_at > now();
