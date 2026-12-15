import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

/**
 * Sinh service worker (sw.js) lúc build, kèm danh sách mọi tệp của bản build.
 * Trình duyệt lưu sẵn toàn bộ app sau lần mở đầu tiên, nên khi GitHub Pages không phản hồi
 * người dùng vẫn mở và dùng được app (mọi xử lý đều diễn ra trong trình duyệt).
 */
function serviceWorker() {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const version = createHash('sha256').update(files.sort().join('\n')).digest('hex').slice(0, 12);
      const source = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// base './' để chạy được dưới đường dẫn con của GitHub Pages (/Seating_Arrangement/).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
  plugins: [serviceWorker()],
});
