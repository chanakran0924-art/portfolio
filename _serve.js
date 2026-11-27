const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.ttf': 'font/ttf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.svg': 'image/svg+xml',
    '.glb': 'model/gltf-binary'
};

function send(res, file, stat, start, end) {
    const type = types[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const stream = fs.createReadStream(file, { start: start, end: end });
    stream.on('error', function () {
        if (!res.headersSent) res.writeHead(500);
        res.end();
    });
    res.on('close', function () { stream.destroy(); });
    if (start === 0 && end === stat.size - 1) {
        res.writeHead(200, {
            'Content-Type': type,
            'Content-Length': stat.size,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-cache'
        });
    } else {
        res.writeHead(206, {
            'Content-Type': type,
            'Content-Length': end - start + 1,
            'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-cache'
        });
    }
    stream.pipe(res);
}

http.createServer((req, res) => {
    let urlPath;
    try {
        urlPath = decodeURIComponent(req.url.split('?')[0]);
    } catch (e) {
        res.writeHead(400);
        res.end();
        return;
    }
    const file = path.normalize(path.join(root, urlPath));
    if (!file.startsWith(root)) {
        res.writeHead(403);
        res.end();
        return;
    }
    fs.stat(file, (err, stat) => {
        if (err || !stat.isFile()) {
            res.writeHead(404);
            res.end('missing');
            return;
        }
        const range = req.headers.range;
        if (!range) {
            send(res, file, stat, 0, stat.size - 1);
            return;
        }
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!m) {
            res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
            res.end();
            return;
        }
        let start = m[1] === '' ? stat.size - 1 : parseInt(m[1], 10);
        let end = m[2] === '' ? stat.size - 1 : parseInt(m[2], 10);
        if (m[1] === '' && m[2] !== '') {
            const n = parseInt(m[2], 10);
            start = Math.max(0, stat.size - n);
            end = stat.size - 1;
        }
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
            res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
            res.end();
            return;
        }
        send(res, file, stat, start, Math.min(end, stat.size - 1));
    });
}).listen(8765, '127.0.0.1', () => {
    console.log('serving ' + root);
});
