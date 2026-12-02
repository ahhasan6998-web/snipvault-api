INSERT INTO snippets (id, title, language, code, description, created_at, updated_at) VALUES
('00000000-0000-4000-8000-000000000001', 'Debounce decorator', 'python',
 'import functools, threading

def debounce(wait):
    def deco(fn):
        timer = None
        @functools.wraps(fn)
        def wrapper(*a, **kw):
            nonlocal timer
            if timer: timer.cancel()
            timer = threading.Timer(wait, fn, a, kw)
            timer.start()
        return wrapper
    return deco',
 'Delay a call until no new calls arrive for `wait` seconds.', '2025-01-01T10:00:00.000Z', '2025-01-01T10:00:00.000Z'),
('00000000-0000-4000-8000-000000000002', 'Typed fetch wrapper', 'typescript',
 'export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}',
 'Generic JSON fetch helper that throws on non-2xx.', '2025-01-02T10:00:00.000Z', '2025-01-02T10:00:00.000Z'),
('00000000-0000-4000-8000-000000000003', 'Thread-safe singleton', 'java',
 'public final class Config {
    private static volatile Config instance;
    private Config() {}
    public static Config get() {
        if (instance == null) {
            synchronized (Config.class) {
                if (instance == null) instance = new Config();
            }
        }
        return instance;
    }
}',
 'Double-checked locking singleton.', '2025-01-03T10:00:00.000Z', '2025-01-03T10:00:00.000Z'),
('00000000-0000-4000-8000-000000000004', 'RAII scope guard', 'cpp',
 '#include <utility>

template <class F>
class ScopeGuard {
    F f_;
public:
    explicit ScopeGuard(F f) : f_(std::move(f)) {}
    ~ScopeGuard() { f_(); }
    ScopeGuard(const ScopeGuard&) = delete;
};',
 'Run a callable when leaving scope.', '2025-01-04T10:00:00.000Z', '2025-01-04T10:00:00.000Z'),
('00000000-0000-4000-8000-000000000005', 'Top N per group', 'sql',
 'SELECT * FROM (
  SELECT e.*, ROW_NUMBER() OVER (PARTITION BY dept ORDER BY salary DESC) AS rn
  FROM employees e
) WHERE rn <= 3;',
 'Window-function query for the top 3 earners per department.', '2025-01-05T10:00:00.000Z', '2025-01-05T10:00:00.000Z'),
('00000000-0000-4000-8000-000000000006', 'Worker pool', 'go',
 'func pool(jobs <-chan int, n int, work func(int)) {
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range jobs { work(j) }
		}()
	}
	wg.Wait()
}',
 'Fan out jobs over n goroutines.', '2025-01-06T10:00:00.000Z', '2025-01-06T10:00:00.000Z');

INSERT INTO tags (name) VALUES ('utility'), ('concurrency'), ('pattern'), ('web'), ('query');

INSERT INTO snippet_tags (snippet_id, tag_id) VALUES
('00000000-0000-4000-8000-000000000001', (SELECT id FROM tags WHERE name = 'utility')),
('00000000-0000-4000-8000-000000000001', (SELECT id FROM tags WHERE name = 'concurrency')),
('00000000-0000-4000-8000-000000000002', (SELECT id FROM tags WHERE name = 'web')),
('00000000-0000-4000-8000-000000000002', (SELECT id FROM tags WHERE name = 'utility')),
('00000000-0000-4000-8000-000000000003', (SELECT id FROM tags WHERE name = 'pattern')),
('00000000-0000-4000-8000-000000000003', (SELECT id FROM tags WHERE name = 'concurrency')),
('00000000-0000-4000-8000-000000000004', (SELECT id FROM tags WHERE name = 'pattern')),
('00000000-0000-4000-8000-000000000005', (SELECT id FROM tags WHERE name = 'query')),
('00000000-0000-4000-8000-000000000006', (SELECT id FROM tags WHERE name = 'concurrency'));
