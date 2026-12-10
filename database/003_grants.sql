-- Run as a superuser after creating the app user:
--   CREATE USER dashboard_user WITH PASSWORD '<choose-a-password>';
GRANT ALL ON ALL TABLES IN SCHEMA public TO dashboard_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO dashboard_user;
