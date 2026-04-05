# Kiddit (Kid-safe Reddit-style Discussion App)

A simple full-stack app where kids can:
- Register with Gmail + username + password
- Login with Gmail or username + password
- Start a discussion using a question
- Join and chat in any discussion
- View discussions they started and participated in

## Safety Features Included
- Auto-correction of harmful words into safer alternatives
- Auto-masking of links, email addresses, and phone numbers
- Rate limiting to reduce spam and abuse
- Input validation and length limits
- Secure password hashing with bcrypt

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Start app:

```bash
npm start
```

3. Open:

```text
http://localhost:3000
```

## Notes
- Default JWT secret is for development only. Set `JWT_SECRET` in production.
- Data is stored in `kiddit.db`.
