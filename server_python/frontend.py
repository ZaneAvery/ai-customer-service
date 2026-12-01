"""Serve the compiled React app alongside the API, from the build directory only."""
from pathlib import Path

from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.responses import HTMLResponse
from starlette.staticfiles import StaticFiles


class FrontendFiles(StaticFiles):
    API_PATHS = {"proxy", "getScenes", "getVoiceConfig", "saveVoiceConfig"}

    def __init__(self, directory: Path):
        self.build_dir = directory
        super().__init__(directory=directory, html=True, check_dir=False)

    async def check_config(self):
        # The API must remain usable before the first frontend build.
        pass

    async def get_response(self, path, scope):
        if scope["method"] not in {"GET", "HEAD"}:
            raise HTTPException(status_code=405)
        parts = scope["path"].replace("\\", "/").strip("/").split("/")
        if any(part.startswith(".") or ":" in part for part in parts):
            raise HTTPException(status_code=404)
        first = parts[0]
        if first in self.API_PATHS:
            raise HTTPException(status_code=405 if len(parts) == 1 else 404)
        if first in {"api", "docs", "redoc", "openapi.json"}:
            raise HTTPException(status_code=404)
        if not (self.build_dir / "index.html").is_file():
            return HTMLResponse(
                '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                '<title>请先编译客服网页</title><h1>后台已运行，网页尚未编译</h1>'
                '<p>请在项目根目录执行：</p>'
                '<pre>npm run build</pre>'
                '<p>编译完成后刷新本页面即可。</p></html>',
                status_code=503,
            )
        try:
            return await super().get_response(path, scope)
        except HTTPException as error:
            # React Router handles navigation; missing assets/APIs remain errors.
            if (error.status_code != 404 or first == "static" or Path(path).suffix
                    or "text/html" not in Headers(scope=scope).get("accept", "")):
                raise
            return await super().get_response("index.html", scope)

    def file_response(self, full_path, stat_result, scope, status_code=200):
        response = super().file_response(full_path, stat_result, scope, status_code)
        if Path(full_path).name == "index.html":
            response.headers["Cache-Control"] = "no-cache"
        return response
