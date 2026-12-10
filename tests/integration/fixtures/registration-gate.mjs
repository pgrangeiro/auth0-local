import { createServer } from 'node:http';

createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(204).end();
    return;
  }
  let body = '';
  request.setEncoding('utf8');
  request.on('data', (chunk) => {
    body += chunk;
  });
  request.on('end', () => {
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (
      request.method !== 'POST' ||
      request.url !== '/check' ||
      data.password !== 'synthetic-signup-password' ||
      data.client_id !== 'synthetic-client' ||
      data.user_metadata?.nested?.value !== 'synthetic'
    ) {
      response.writeHead(400).end();
      return;
    }
    response
      .writeHead(data.signupEmail === 'denied@example.test' ? 403 : 204)
      .end();
  });
}).listen(3000, '0.0.0.0');
