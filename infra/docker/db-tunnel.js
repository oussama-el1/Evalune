// Used by `pnpm db:tunnel`: forwards this container's port 5432 to the private `db` service, so the
// production-style database is reachable from this machine only (127.0.0.1:5432), for Prisma Studio.
const net = require('node:net')

const server = net.createServer((client) => {
  const database = net.connect(5432, 'db')
  client.pipe(database).pipe(client)
  client.on('error', () => database.destroy())
  database.on('error', () => client.destroy())
})

server.listen(5432, () => console.log('Tunnel open: 127.0.0.1:5432 -> db:5432'))
