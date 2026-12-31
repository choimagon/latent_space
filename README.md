# Latent Space

[블로그 열기](https://choimagon.github.io/latent_space/) · [글 원본](./posts) · [배포 기록](https://github.com/choimagon/latent_space/actions/workflows/pages.yml)

하루의 생각과 배움을 날짜별로 기록하는 개인 블로그입니다. GitHub Pages에서 읽고, 브라우저에서 작성한 글은 이 저장소의 `main` 브랜치에 Markdown 파일로 저장합니다.

## 글 쓰기

1. 홈 왼쪽 달력에서 날짜를 고릅니다. 점이 하나면 글 한 편, 두 개면 두 편 이상입니다. 날짜를 한 번 더 누르거나 목록 제목 옆의 닫기 버튼을 누르면 전체 글로 돌아옵니다.
2. **글쓰기**를 눌러 제목과 본문을 작성합니다. 달력에서 날짜를 선택하지 않으면 한국 시간으로 오늘이 설정됩니다. 같은 날에도 여러 편을 쓸 수 있습니다.
3. 카테고리를 선택하거나 직접 입력하고, 태그와 책갈피 모양의 표지를 고릅니다. 표지 없이 쓰려면 **표지 없음**을 선택합니다. Markdown을 지원하며 **미리보기**에서 결과를 확인할 수 있습니다.
4. **GitHub 저장**을 누르고 공개 범위를 확인한 뒤 **GitHub에 공개 저장**을 누릅니다. 저장에 성공하면 바로 읽을 수 있습니다. 다른 방문자에게는 GitHub Actions의 배포가 완료된 후 반영됩니다.

다른 기기에서 배포가 끝나기 전에 글을 보려면 고양이 메뉴의 **GitHub에서 최신 글 불러오기**를 누르세요. 공개 저장소에 있는 글 중 바뀐 파일만 가져와 현재 화면에 반영합니다. 초안은 건드리지 않습니다.

**이 사이트와 저장소는 공개되어 있습니다.** 저장한 글은 삭제한 뒤에도 Git 기록에 남습니다. 비밀 정보와 개인 정보가 담긴 메모는 올리지 마세요.

### GitHub 연결

오른쪽 위의 고양이 아이콘에서 **GitHub 연결**을 누르거나 글 저장 단계에서 연결합니다.

- [세분화된 개인용 액세스 토큰 발급](https://github.com/settings/personal-access-tokens/new?name=Latent%20Space&target_name=choimagon&contents=write) 화면에서 소유자를 `choimagon`으로 지정합니다.
- **Only select repositories**에서 `latent_space`만 선택하고 저장소 권한 **Contents**를 **Read and write**로 설정합니다. 만료일도 지정합니다.
- 토큰은 사이트의 GitHub 연결창에만 입력합니다. 코드, 게시물, 채팅, 환경 설정 파일에 넣지 않습니다. 입력값은 현재 탭의 메모리에서만 사용하고 브라우저 저장소에 기록하지 않습니다. 새로고침하거나 탭을 닫으면 다시 연결해야 합니다.
- 글을 읽고 검색하는 데에는 연결이 필요하지 않습니다. [GitHub 토큰 관리 안내](https://docs.github.com/ko/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)

토큰이 없어도 새 글을 올릴 수 있습니다. 저장창에서 **파일로 직접 올리기**를 고른 뒤 Markdown 파일을 내려받습니다. **GitHub 업로드 열기**에서 파일 이름을 유지한 채 추가하고 **Commit changes**를 누릅니다. 배포를 기다리거나 고양이 메뉴에서 최신 글을 불러오세요. 원본과 초안의 내용이 같으면 바로 이어서 수정할 수 있습니다. 내용이 다르면 원본을 보호하고 초안을 새 글로 복사할 수 있습니다.

### 초안과 예시

- 입력할 때마다 이 브라우저의 로컬 저장소에 초안을 남깁니다. 고양이 아이콘의 **임시 저장 글**에서 다시 엽니다. `⌘/Ctrl + S`도 임시 저장입니다. 사이트 데이터 삭제나 시크릿 창 종료 시 초안이 사라질 수 있으므로 중요한 글은 편집기 아래쪽의 다운로드 버튼으로 백업하세요.
- 초안과 북마크는 기기 간에 동기화되지 않습니다. 같은 브라우저를 공유하는 사람은 읽을 수 있습니다.
- 처음에는 `sample: true`인 예시 글을 표시합니다. 실제 글을 처음 저장하면 예시는 목록과 달력에서 숨겨집니다. 고양이 메뉴나 하단에서 다시 켤 수 있습니다.
- `⌘/Ctrl + K`로 제목, 본문, 카테고리, 날짜, 태그를 검색합니다. 글을 열어 **링크 복사**로 개별 페이지를 공유할 수 있습니다.
- 그 사이 다른 기기에서 원본을 바꿨다면 새 버전으로 덮어쓰지 않습니다. 초안을 내려받고 새로고침한 다음 최신 글과 비교하세요.

## 파일로 작성하기

편집기에서 내려받은 `.md` 파일을 [posts](./posts)에 추가해도 됩니다. 파일 이름은 영문 소문자와 숫자, `-`, `_`를 사용하며 같은 이름을 쓰면 기존 글에 반영됩니다.

```md
---
title: "오늘의 발견"
date: "2026-12-31"
category: "생각"
tags: ["기록", "질문"]
cover: "journal"
created: "2026-12-31T21:00:00+09:00"
---

오늘 새로 알게 된 것을 적습니다.
```

`cover`는 `journal`, `latent`, `peaks`, `library`, `moon`, `none` 중 하나입니다. 본문에는 HTTPS 이미지 주소도 사용할 수 있습니다. 외부 이미지는 해당 사이트에서 불러옵니다.

## 개발 및 배포

Node.js 24에서 아래 명령을 실행합니다.

```sh
npm ci
npm run dev
```

- `npm test`로 달력, 파일 형식, 버전 비교 로직을 확인합니다.
- `npm run build`는 타입과 글 형식을 검증한 뒤 `dist/`에 정적 사이트와 글별 공유 페이지를 생성합니다.
- `npm run preview`로 배포 결과를 로컬에서 확인합니다.
- `npx playwright install chromium` 후 `npm run test:ui`를 실행하면 실제 GitHub 쓰기 요청을 가로챈 상태로 브라우저 동작을 검증합니다. Chrome이 설치되어 있으면 `PLAYWRIGHT_CHANNEL=chrome npm run test:ui`도 사용할 수 있습니다.
- `main`에 변경 사항을 올리면 [배포 워크플로](.github/workflows/pages.yml)가 테스트와 빌드를 거쳐 GitHub Pages에 반영합니다. 브라우저는 GitHub의 [파일 생성 및 수정 API](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)를 사용합니다.

## 디자인

로고와 브라우저 탭 아이콘은 세 권의 책과 선반을 그린 SVG입니다. 표지는 제목 왼쪽에 세로로 긴 책갈피 모양으로 표시합니다. 밤하늘, 책상, 산, 서재 일러스트는 이 프로젝트를 위해 생성했습니다. 고양이 아바타와 잠재 공간의 점과 곡선은 Antigravity로 제작했습니다. 글꼴은 Pretendard와 Manrope입니다. 글꼴의 라이선스 사본은 빌드 결과에 포함됩니다.
