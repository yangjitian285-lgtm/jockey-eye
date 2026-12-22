"""
Local HTTP server for JOCKEY EYE — Photorealistic G1 Edition.
Serves external .glb, PBR .png/.webp textures, and 360° skyboxes cleanly with CORS & proper MIME types.
"""
import http.server
import socketserver
import webbrowser
import threading
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
ROOT = os.path.dirname(os.path.abspath(__file__))


class GameHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.glb': 'model/gltf-binary',
        '.gltf': 'model/gltf+json',
        '.webp': 'image/webp',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.json': 'application/json',
        '.js': 'application/javascript; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

    def log_message(self, fmt, *args):
        # Quiet clean logs (only errors or manifest/glb loads)
        msg = fmt % args
        if '404' in msg or '.glb' in msg or 'manifest.json' in msg:
            print(f"[JOCKEY EYE] {msg}")


if __name__ == '__main__':
    os.chdir(ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), GameHandler) as httpd:
        url = f'http://127.0.0.1:{PORT}/index.html'
        print('=' * 60)
        print(f'  JOCKEY EYE 〜伝説への挑戦〜  [Neon × Blender G1 Edition]')
        print(f'  Server running at: {url}')
        print('  Close this window (or press Ctrl+C) to stop the server.')
        print('=' * 60)
        if '--no-open' not in sys.argv:
            threading.Timer(0.6, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nServer stopped.')
