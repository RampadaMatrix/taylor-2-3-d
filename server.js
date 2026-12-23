import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const app = express();
const entryFile = path.join(__dirname, 'taylor-series-3d.html');

app.disable('x-powered-by');

app.use('/css', express.static(path.join(__dirname, 'css'), { fallthrough: false }));
app.use('/js', express.static(path.join(__dirname, 'js'), { fallthrough: false }));

app.get(['/', '/index.html', '/taylor-series-3d.html'], (_req, res) => {
  res.sendFile(entryFile);
});

app.use((_req, res) => {
  res.status(404).type('text/plain').send('Not found');
});

app.listen(PORT, HOST, () => {
  console.log(`Math Studio · Taylor Series 3D running at http://${HOST}:${PORT}`);
});
