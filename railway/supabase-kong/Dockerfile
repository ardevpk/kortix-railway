# Railway target: Kong with the repo's declarative config and entrypoint baked
# in. The sibling kong.yml is the compose asset with upstreams retargeted to
# <service>.railway.internal and the realtime/functions services removed.
FROM kong/kong:3.9.1

COPY railway/supabase-kong/kong.yml /home/kong/temp.yml
COPY apps/cli/src/self-host/assets/supabase/volumes/api/kong-entrypoint.sh /home/kong/kong-entrypoint.sh

ENTRYPOINT ["/bin/sh", "/home/kong/kong-entrypoint.sh"]
