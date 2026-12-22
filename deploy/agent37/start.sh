#!/bin/bash
# next on 127.0.0.1:3001, the front door on :3000 (the public port), and the one-minute scheduler
# the standalone server listens on $HOSTNAME, which the platform sets to the machine name: pin it to loopback
HOSTNAME=127.0.0.1 PORT=3001 node server.js &
node front.mjs &
# the form-filling machine (ROLE=runner) only does what the main one asks: one scheduler for the whole app
# an if, not `[ ... ] || node cron.mjs &`: that puts the test itself in the background too, it ends at once on the
# form-filling machine, and `wait -n` below then takes the whole server down
if [ "${ROLE:-}" != "runner" ]; then node cron.mjs & fi
wait -n
exit $?
