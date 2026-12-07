-- Privilégios da conta da aplicação (DB-20, DT022, RNF034). Rodar como uma conta administrativa, depois das migrations,
-- com o banco da aplicação como banco padrão. Idempotente: revoga tudo e concede de novo.
-- audit_log é append-only: só SELECT e INSERT. Sem DDL e sem acesso a _prisma_migrations (migrations rodam com outra conta).
-- Toda tabela nova do schema entra aqui (tests/architecture/audit-log-grants.test.js).
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'hotel_app'@'%';
GRANT SELECT, INSERT ON `audit_log` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `user` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `password_reset_token` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_manager` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_review_note` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `acceptance_type` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_acceptance` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_policy` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_unit` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `address` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `unit_phone` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `system_setting` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_type` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `bed_configuration` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_type_history` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_price_history` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_price_period` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_image` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `unit_image` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_type_image` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `unit_block` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_block` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `reservation` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `reservation_room` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `reservation_room_night` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `guest` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `review` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `review_score` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `review_media` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `review_comment` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `review_report` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `amenity` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `hotel_amenity` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `unit_amenity` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_type_amenity` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `room_amenity` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `search_history` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `search_impression` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `search_click` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `notification` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `email_delivery` TO 'hotel_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `job_execution` TO 'hotel_app'@'%';
