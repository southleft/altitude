import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';

const publicPort = Number.parseInt(process.env.PORT ?? '', 10);
if (!Number.isInteger(publicPort) || publicPort < 1 || publicPort > 65535) {
  console.error('PORT must be an integer between 1 and 65535.');
  process.exit(1);
}

const probe = net.createServer();
probe.listen(0, '127.0.0.1', () => {
  const address = probe.address();
  const astroPort = typeof address === 'object' && address ? address.port : null;
  probe.close(() => start(astroPort));
});

probe.on('error', (error) => {
  console.error(error);
  process.exit(1);
});

function start(astroPort) {
  if (!astroPort) {
    console.error('Unable to reserve an internal port for Astro.');
    process.exit(1);
  }

  const astro = spawn(
    'pnpm',
    ['--filter', 'al-app-docs', 'exec', 'astro', 'dev', '--host', '127.0.0.1', '--port', String(astroPort)],
    { stdio: 'inherit' },
  );

  const server = http.createServer((request, response) => {
    if (request.url === '/') {
      response.writeHead(302, { location: '/docs/' });
      response.end();
      return;
    }

    const upstream = http.request(
      {
        hostname: '127.0.0.1',
        port: astroPort,
        method: request.method,
        path: request.url,
        headers: request.headers,
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      },
    );

    upstream.on('error', () => {
      response.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '1' });
      response.end('The documentation preview is starting.');
    });
    request.pipe(upstream);
  });

  server.on('upgrade', (request, socket, head) => {
    const upstream = net.connect(astroPort, '127.0.0.1', () => {
      const headers = Object.entries(request.headers)
        .map(([name, value]) => `${name}: ${value}`)
        .join('\r\n');
      upstream.write(`${request.method} ${request.url} HTTP/${request.httpVersion}\r\n${headers}\r\n\r\n`);
      if (head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
  });

  const shutdown = (signal) => {
    server.close();
    astro.kill(signal);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  astro.on('exit', (code, signal) => {
    server.close(() => process.exit(signal ? 1 : (code ?? 1)));
  });

  server.listen(publicPort, '0.0.0.0');
}
