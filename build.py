# src/ 의 엔진·화면 코드를 합쳐 하나짜리 index.html 을 만듭니다.
from pathlib import Path
root = Path(__file__).parent
s = (root / 'src/index.src.html').read_text(encoding='utf-8')
s = s.replace('/*ENGINE*/', (root / 'src/engine.js').read_text(encoding='utf-8'))
s = s.replace('<script src="app.js"></script>', '<script>\n' + (root / 'src/app.js').read_text(encoding='utf-8') + '\n</script>')
(root / 'index.html').write_text(s, encoding='utf-8')
print('index.html 생성 완료')
