-- Conta local da aplicação (DB-20). Só para desenvolvimento: em produção o operador cria a conta com senha forte.
-- Os GRANTs dependem das tabelas e entram depois das migrations (npm run db:grant).
CREATE USER IF NOT EXISTS 'hotel_app'@'%' IDENTIFIED BY 'hotel_app';
