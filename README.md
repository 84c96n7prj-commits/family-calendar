# 우리집 공유 캘린더

카카오톡 가족방에 링크를 고정해두고, 가족이 함께 보고 수정하는 공유 캘린더입니다.

- 화면: GitHub Pages에 올리는 정적 웹앱 (`index.html`, `styles.css`, `app.js`)
- 데이터: Supabase
- 로그인 없이 가족 비밀키가 들어 있는 링크로 사용합니다.

> **중요:** 링크를 아는 사람은 누구나 일정을 보고, 추가하고, 수정하고, 삭제할 수 있습니다.
> 가족 카톡방 밖으로 링크를 공유하지 마세요. 링크가 새어 나갔다고 생각되면 아래 “비밀키 바꾸기”를 따라 새 비밀키로 교체하세요.

---

## 먼저 로컬에서 미리보기 (데모 모드)

`config.js`의 값이 placeholder인 상태에서는 Supabase에 연결하지 않고, 이 기기의 브라우저 `localStorage`에만 저장되는 데모 모드로 동작합니다.

폴더에서 간단한 서버를 실행한 뒤 브라우저로 여세요.

```bash
python3 -m http.server 8000
```

그다음 `http://localhost:8000` 으로 접속하면 달력, 일정 추가·수정·삭제, 다가오는 일정을 미리 볼 수 있습니다. 데모 일정은 가족과 공유되지 않습니다.

---

## 1단계: Supabase 프로젝트 만들기

1. [Supabase](https://supabase.com/)에 가입하고 새 프로젝트를 만듭니다.
2. 프로젝트가 준비되면 왼쪽 메뉴에서 **SQL Editor**를 엽니다.
3. 이 폴더의 `supabase-schema.sql` 파일 전체를 복사해 붙여넣고 **Run**을 누릅니다.
4. 가족 비밀키를 정합니다. 길고 추측하기 어려운 값으로 만드세요.
   - 좋은 예: `momonga-family-2026-긴-무작위-문자열`
   - 피할 예: 생일, 전화번호, `1234`, 가족 이름만 있는 값
5. SQL Editor에서 아래 문장을 따로 실행합니다. `여기에-가족-비밀키` 부분만 실제 비밀키로 바꾸세요.

   ```sql
   insert into public.family_config (id, secret_hash)
   values (1, encode(extensions.digest('여기에-가족-비밀키', 'sha256'), 'hex'))
   on conflict (id) do update set secret_hash = excluded.secret_hash;
   ```

   DB에는 비밀키 원문이 아니라 SHA-256 해시만 저장됩니다.

6. Supabase 대시보드에서 **Project Settings > API**로 이동합니다.
7. 아래 두 값을 복사합니다.
   - **Project URL**
   - **anon public key**
8. 이 폴더의 `config.js`를 열어 placeholder를 실제 값으로 바꿉니다.

   ```js
   window.FAMILY_CALENDAR_CONFIG = {
     SUPABASE_URL: "https://내프로젝트.supabase.co",
     SUPABASE_ANON_KEY: "anon-public-key-값"
   };
   ```

> **절대 `service_role` 키를 넣지 마세요.**
> `service_role` 키는 보안 규칙을 우회하는 관리자 키입니다. GitHub에 올리면 누구나 DB를 마음대로 다룰 수 있게 됩니다.
> `config.js`에는 **anon public key만** 넣습니다. anon 키는 공개되어도 되도록 설계된 키이고, 실제 접근 통제는 비밀키를 검사하는 RPC 함수가 담당합니다.

---

## 2단계: GitHub에 올리고 GitHub Pages 켜기

1. [GitHub](https://github.com/)에서 새 저장소(repository)를 만듭니다. 예: `family-calendar`
2. 이 폴더의 파일들을 저장소에 올립니다.

   ```bash
   git init
   git add index.html styles.css app.js config.js supabase-schema.sql README.md
   git commit -m "Add family shared calendar"
   git branch -M main
   git remote add origin https://github.com/<내-깃허브-아이디>/family-calendar.git
   git push -u origin main
   ```

   `<내-깃허브-아이디>`와 저장소 이름은 실제 값으로 바꾸세요. 이미 저장소를 만들 때 README를 추가했다면, push 전에 GitHub 안내에 따라 원격 변경사항을 먼저 받아오세요.

3. GitHub 저장소에서 **Settings > Pages**로 이동합니다.
4. **Build and deployment**에서 Source를 **Deploy from a branch**로 선택합니다.
5. Branch는 `main`, 폴더는 `/ (root)`로 선택하고 **Save**를 누릅니다.
6. 잠시 기다리면 Pages 주소가 표시됩니다. 보통 아래 형태입니다.

   ```text
   https://<내-깃허브-아이디>.github.io/family-calendar/
   ```

---

## 3단계: 카톡방에 고정할 링크 만들기

Pages 주소 뒤에 `#key=`와 가족 비밀키를 붙입니다.

```text
https://<내-깃허브-아이디>.github.io/family-calendar/#key=<가족-비밀키>
```

예시 형태:

```text
https://example.github.io/family-calendar/#key=momonga-family-2026-긴-무작위-문자열
```

이 링크를 가족 카톡방에 보내고 공지/고정 메시지로 등록하세요.

가족이 링크를 누르면:

1. 앱이 주소의 `#key=` 뒤 비밀키를 읽습니다.
2. 그 기기의 브라우저에 비밀키를 저장합니다.
3. 주소창에서는 비밀키가 보이지 않도록 해시를 지웁니다.
4. 다음부터는 비밀키를 다시 입력하지 않아도 됩니다.

비밀키 없이 주소만 열면 비밀키 입력 화면이 나옵니다. 한 번 입력하면 그 기기에 저장됩니다.

> 다시 한 번 강조합니다. **이 링크를 아는 사람은 누구나 일정을 보고 수정할 수 있습니다.**
> 가족방 밖으로 보내지 말고, 캡처해서 다른 곳에 올리지도 마세요.

---

## 보안 방식 설명

이 앱은 anon 키로 `events` 테이블을 직접 읽거나 쓰지 않습니다.

- `events`와 `family_config` 테이블은 Row Level Security(RLS)가 켜져 있습니다.
- `anon`과 `authenticated` 역할의 직접 테이블 권한은 모두 회수(revoke)했습니다.
- 브라우저가 호출할 수 있는 것은 아래 세 RPC 함수뿐입니다.
  - `list_events(p_secret)`
  - `upsert_event(p_secret, ...)`
  - `delete_event(p_secret, p_id)`
- 각 RPC는 `security definer` 함수이며, 가족 비밀키의 해시가 `family_config`에 저장된 해시와 맞을 때만 동작합니다.
- 비밀키가 틀리면 일정 조회·저장·삭제가 모두 거부됩니다.

그래서 GitHub에 공개되는 것은 anon public key뿐이며, 비밀키를 모르는 사람은 anon 키만으로 가족 일정을 볼 수 없습니다.

---

## 비밀키 바꾸기

링크가 가족 밖으로 나갔거나 비밀키를 바꾸고 싶으면:

1. Supabase SQL Editor에서 새 비밀키로 해시를 교체합니다.

   ```sql
   insert into public.family_config (id, secret_hash)
   values (1, encode(extensions.digest('새-가족-비밀키', 'sha256'), 'hex'))
   on conflict (id) do update set secret_hash = excluded.secret_hash;
   ```

2. 카톡방 고정 링크를 새 링크로 교체합니다.

   ```text
   https://<내-깃허브-아이디>.github.io/family-calendar/#key=<새-가족-비밀키>
   ```

3. 가족에게 새 고정 링크로 다시 들어와 달라고 안내합니다. 예전 비밀키가 저장된 기기는 새 링크를 누르면 자동으로 교체됩니다.

---

## 파일 설명

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 구조 |
| `styles.css` | 모몽가 파스텔 테마, 모바일 우선 스타일 |
| `app.js` | 달력, 일정 추가·수정·삭제, Supabase RPC 호출, 데모 모드 |
| `config.js` | Supabase Project URL과 anon public key 설정 |
| `supabase-schema.sql` | 테이블, RLS, 비밀키 검사 RPC 함수 |
| `README.md` | 이 안내서 |

## 기능

- 월 달력 보기, 이전/다음 달 이동, 오늘 버튼
- 날짜 선택 후 그날 일정 목록 보기
- 일정 추가·수정·삭제
  - 제목, 날짜, 시작/끝 시간 또는 하루 종일
  - 가족 이름, 카테고리, 메모
- 오늘부터 30일 안의 다가오는 일정 목록
- Supabase를 통한 가족 간 일정 동기화
- 2026~2027년 국가 공휴일 표시, 토요일 파란색·일요일/공휴일 빨간색, 달력은 2027년 12월까지
- 생필품 부탁 탭: 자주 부탁하는 품목 버튼, 부탁 추가, 주문 완료 체크, 목록 복사 (기존 프로젝트는 `supabase-shopping.sql`을 SQL Editor에서 한 번 실행)
- Supabase 설정 전에는 `localStorage` 데모 모드로 미리보기
