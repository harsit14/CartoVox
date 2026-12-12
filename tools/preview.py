"""Local website preview with permanent page redirects."""
import argparse
import functools
import http.server
from pathlib import Path

class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version='HTTP/1.1'

    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()

    def send_head(self):
        path = self.path.split("?", 1)[0]
        if path in self.redirects:
            self.send_response(301)
            self.send_header("Location", self.redirects[path])
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        if path.startswith(("/media/guides/", "/img/discover/")):
            self.send_error(404)
            return None
        return super().send_head()

    def log_message(self,format,*args):pass

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--directory',type=Path,default=Path.cwd());p.add_argument('--port',type=int,default=8344);a=p.parse_args()
    Handler.redirects = {}
    rules = a.directory / "_redirects"
    if rules.exists():
        for line in rules.read_text().splitlines():
            parts = line.split()
            if len(parts) == 3 and parts[2] == "301" and parts[1].startswith("/"):
                Handler.redirects[parts[0]] = parts[1]
    server=http.server.ThreadingHTTPServer(('127.0.0.1',a.port),functools.partial(Handler,directory=str(a.directory.resolve())))
    print(f'Guide preview: http://127.0.0.1:{a.port}/',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
