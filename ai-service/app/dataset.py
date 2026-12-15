"""Synthetic, labelled HTTP requests for training and evaluation.

Honest limits: the data is generated from templates, not captured from real traffic. To keep the test
score from being trivially high, the templates are split: the last quarter of every class is used
ONLY in the test set, so the model is evaluated on attack variants it never saw during training.
Payloads are deliberately simple probe patterns (no working exploits), so the file is harmless text.
"""
import random

LABELS = ["benign", "sqli", "xss", "traversal", "cmdi"]

WORDS = ["laptop", "shoes", "invoice", "backup", "report", "server", "monitor", "price", "user", "porto", "lisboa", "veeam", "zabbix"]
PATHS = ["/products", "/search", "/api/v1/users", "/blog", "/cart/add", "/download", "/view", "/api/v1/jobs", "/account", "/docs"]
PARAMS = ["id", "q", "page", "file", "name", "item", "sort", "lang", "path", "host"]

BENIGN = [
    "{path}?{p}={n}", "{path}/{n}", "{path}?{p}={w}&page={n}", "/static/js/app.{h}.js", "/images/{w}-{n}.png",
    "{path}?{p}={w}+{w2}", "/", "/login", "{path}?sort={w}&order=desc", "/blog/{w}-{w2}-{n}",
    "/api/v1/backups/{n}/status", "/assets/css/main.{h}.css", "{path}?{p}={w}%20{w2}", "/health",
    "{path}?{p}=o'neil", "/docs/{w}/getting-started", "{path}?date=2026-12-{n}", "/export?format=csv&from={n}",
]
SQLI = [
    "' or '1'='1", "1 union select name from users--", "admin'--", "1' and sleep(5)--", "1 or 1=1",
    "' union select null,version()--", "%27%20or%201%3d1--", "1' order by 10--", "') or ('a'='a",
    "1 and 1=2 union select 1,2--", "1' and '1'='1", "1 or true--",
    "%27%20union%20select%201,2--", "x' or 'x'='x", "1' group by 1--", "1 and 1=1--",
]
XSS = [
    "<script>alert(1)</script>", "\"><img src=x onerror=alert(1)>", "<svg onload=alert(1)>", "javascript:alert(1)",
    "%3cscript%3ealert(1)%3c/script%3e", "<body onload=alert(1)>", "<iframe src=javascript:alert(1)>", "'-alert(1)-'",
    "<details open ontoggle=alert(1)>", "<a onclick=alert(1)>x</a>", "<b onmouseover=alert(1)>x</b>", "<img src=1 onerror=alert(2)>",
    "%253Cscript%253Ealert(1)%253C%252Fscript%253E", "<input autofocus onfocus=alert(1)>", "<video onerror=alert(1)>", "<div onclick=alert(1)>",
]
TRAVERSAL = [
    "../../../../etc/passwd", "..%2f..%2f..%2fetc%2fhosts", "....//....//etc/passwd", "..\\..\\..\\windows\\win.ini",
    "/etc/passwd", "%2e%2e%2f%2e%2e%2fboot.ini", "../../../../proc/version", "..%252f..%252f..%252fetc%252fpasswd",
    "file:///etc/passwd", "../../../var/log/syslog", "..%5c..%5cwindows%5cwin.ini", "../../../../etc/hostname",
    "....\\\\....\\\\windows\\win.ini", "../../../../etc/hosts", "..;/..;/..;/etc/passwd", "%2e%2e/%2e%2e/etc/passwd",
]
CMDI = [
    "; whoami", "| whoami", "`id`", "$(id)", "&& ping -c 1 127.0.0.1", "; ls -la", "| hostname", "; uname -a",
    "%3b%20ls%20-la", "|| ver", "& dir", "$(sleep 5)", "; echo pwned", "| id", "&& whoami", ";${IFS}id",
]
PAYLOADS = {"sqli": SQLI, "xss": XSS, "traversal": TRAVERSAL, "cmdi": CMDI}


def _split(items: list[str], test: bool) -> list[str]:
    cut = len(items) * 3 // 4
    return items[cut:] if test else items[:cut]


def _benign(rnd: random.Random, templates: list[str]) -> str:
    return rnd.choice(templates).format(path=rnd.choice(PATHS), p=rnd.choice(PARAMS), n=rnd.randint(1, 9999),
                                        w=rnd.choice(WORDS), w2=rnd.choice(WORDS), h=f"{rnd.getrandbits(32):08x}")


def generate(n_per_class: int, test: bool, seed: int) -> list[tuple[str, int]]:
    rnd = random.Random(seed)
    benign_t = _split(BENIGN, test)
    rows = [(_benign(rnd, benign_t), 0) for _ in range(n_per_class)]
    for label, items in PAYLOADS.items():
        pool = _split(items, test)
        for _ in range(n_per_class):
            # The payload lands in a normal-looking request, like real probes do
            rows.append((f"{rnd.choice(PATHS)}?{rnd.choice(PARAMS)}={rnd.choice(pool)}", LABELS.index(label)))
    rnd.shuffle(rows)
    return rows
