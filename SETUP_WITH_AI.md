# Set up ADHWe with an AI assistant

Not a developer? No problem. You can have an AI coding assistant (Claude Code) do the setup for you and explain every step in plain language. This guide has three parts:

- **Part A** — install the tools (one-time).
- **Part B** — one prompt to copy and paste.
- **Part C** — what it costs, and the manual alternative.

---

## Part A — Never used an AI coding tool before? Start here.

Do these once, in order. Take your time; none of it is risky.

1. **Install Claude Code.** Go to **https://claude.com/claude-code** and follow the download/install instructions. Claude Code needs a Claude account (free to create); using Claude Code itself requires a paid Claude plan.

2. **Install Node.js.** Go to **https://nodejs.org** and download the version labeled **LTS** (it's the recommended, most stable one). Run the installer and accept the default options — just keep clicking Continue/Next.

3. **Download the ADHWe project.** On this project's GitHub page, click the green **"Code"** button, then **"Download ZIP."** Once it downloads, **unzip it** and put the folder somewhere easy to find (your Desktop or Documents is perfect).

4. **Open your terminal.**
   - **Mac:** press `Cmd + Space`, type **Terminal**, press Enter.
   - **Windows:** press the Start button, type **Terminal** (or **Command Prompt**), press Enter.

5. **Point the terminal at the ADHWe folder.** In the terminal window, type `cd ` — that's the two letters **c** and **d** followed by a **space** — and then **drag the unzipped ADHWe folder from your file explorer directly onto the terminal window** and let go. It will paste the folder's location for you. Press **Enter**.

6. **Start Claude Code.** Type **`claude`** and press **Enter**. Claude Code will start up inside the ADHWe project folder. (The first time, it may ask you to sign in — follow the prompts.)

You're now ready. Move on to Part B.

---

## Part B — The one prompt to paste

Once Claude Code is running (from Part A, step 6), **copy the entire block below and paste it in**, then press Enter. It tells the assistant exactly what you need.

```
I just downloaded the ADHWe template from GitHub and I am not a developer. Read README.md, TEMPLATE_NOTES.md, and .env.example in this project, then walk me through the full setup one atomic step at a time, waiting for my confirmation after each step before continuing. The steps you need to cover: creating a free Supabase project, running db/schema.sql then db/split_tasks.sql in the Supabase SQL editor, getting my Supabase URL and anon key, generating VAPID keys for push notifications, filling out my .env file from .env.example, running the app locally with npm install and npm run dev, deploying to Vercel, setting up the cron-job.org ping for reminders, and adding the app to my phone's home screen as a PWA with push notifications enabled. Explain anything technical in plain language, and never ask me to write code myself.
```

From here, just follow along. The assistant will go one step at a time and wait for you to say "done" (or ask questions) before moving on. If you get stuck on any step, tell it what you see on your screen and it will help.

---

## Part C — Cost and the manual option

- **Prefer to do it by hand?** Every step above is also written out for humans in **[README.md](./README.md)** — the AI assistant is just a friendlier way through the same steps.
- **What does it cost to run ADHWe?** **$0.** It runs entirely on free tiers: **Supabase** (free), **Vercel** (free), and **cron-job.org** (free). The only possible cost is a subscription for the AI assistant you use to set it up (and optionally an Anthropic API key if you use the in-app AI module builder, which is usage-based and pennies).
