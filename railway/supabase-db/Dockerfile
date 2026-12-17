# Railway target: the official Supabase Postgres image plus the same init SQL
# the self-host compose bind-mounts (Railway has no bind mounts, so bake them).
# The image's entrypoint runs these only on first boot of an empty PGDATA.
#
# Skipped vs. the compose set: logs.sql, pooler.sql — those feed the analytics
# and supavisor services, which this deployment does not run.
FROM supabase/postgres:17.6.1.136

COPY apps/cli/src/self-host/assets/supabase/volumes/db/webhooks.sql /docker-entrypoint-initdb.d/init-scripts/98-webhooks.sql
COPY apps/cli/src/self-host/assets/supabase/volumes/db/roles.sql /docker-entrypoint-initdb.d/init-scripts/99-roles.sql
COPY apps/cli/src/self-host/assets/supabase/volumes/db/jwt.sql /docker-entrypoint-initdb.d/init-scripts/99-jwt.sql
COPY apps/cli/src/self-host/assets/supabase/volumes/db/_supabase.sql /docker-entrypoint-initdb.d/migrations/97-_supabase.sql
COPY apps/cli/src/self-host/assets/supabase/volumes/db/realtime.sql /docker-entrypoint-initdb.d/migrations/99-realtime.sql

COPY railway/supabase-db/entrypoint.sh /railway-entrypoint.sh
RUN chmod +x /railway-entrypoint.sh

ENTRYPOINT ["/railway-entrypoint.sh"]
CMD ["postgres", "-D", "/etc/postgresql"]
