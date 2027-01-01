# electron-update-checklist

A bad website release lasts until you put the old one back. A bad desktop update is already on people's computers, and if it broke the updater, the app can't fetch its own repair.

That's why this list exists. It's for small teams who ship an Electron app outside the app stores and let it update itself. Most of it applies to any setup. The parts about `.yml` files assume `electron-builder` with `electron-updater`.

## What's here

| File | What it's for |
| --- | --- |
| `CHECKLIST.md` | Copy it into an issue for each release and tick it off |
| `check-update-files.mjs` | Checks that the update files match the installers |
| `check-update-files.test.mjs` | Tests for the script |

![Five steps before a desktop update goes out: build, check the signature, check the files, update an old copy, release to a few people](images/image-2.png)

## The line people skip

Section 4: **install the version your users have today and let it update itself.**

Everybody tests the new version. You install it, click around, it's fine. But your users won't install it. Their old copy will find it, download it, check the signature, replace itself and open again, and most of the nasty surprises live in those steps. The usual ones:

- The app ID changed, so Windows ends up with two copies.
- The Windows certificate has a new company name, and the old version refuses the update.
- The Mac build has a `.dmg` but no `.zip`. The updater needs the zip.
- The installer was signed again after the build, so its checksum no longer matches.
- The version number wasn't raised. Nothing breaks and nobody gets the update.

![What you test by running a new installer compared with letting the old version update itself](images/image-3.png)

## The script

It covers the last three. You need Node 22 or newer and nothing else.

```
node check-update-files.mjs dist --previous 2.4.0
```

A folder with a problem in it looks like this:

```
ok       latest.yml: Notes App Setup 2.4.1.exe
PROBLEM  latest-mac.yml: Notes App-2.4.1-mac.zip doesn't match its checksum. Was it signed or rebuilt afterwards?
1 problem(s). Don't publish yet.
```

It reads every update file it finds (`latest.yml`, `latest-mac.yml`, `beta.yml` and so on) and compares names, sizes, checksums and version numbers. It never changes anything. The exit code is 0 when all is well, 1 when there's a problem and 2 when it couldn't run, so your build can stop on it.

Run it twice: on your build folder, and on the files downloaded back from your public address. The second run catches an upload that stopped halfway. If you publish through GitHub Releases, only do the second one, because file names with spaces are changed on the way up.

## Make it your own

Strike out what doesn't fit. A team that only ships to Windows can lose a third of the list. Then add a line each time something gets through.

## What we tested

The script has ten tests, which pass on Node 22:

```
node --test
```

We also ran it on update files for Windows, Mac and Linux written by electron-builder 26, with small pretend installers. We haven't run it on a real signed release yet. It can't check a signature, and it can't tell you whether the update works. Only section 4 can.

This list is kept by WebNX, where [desktop application development](https://webnxglobal.com/services/desktop-application-development/) is part of the day job. If an update has gone wrong for you in a way that isn't covered here, open an issue. We'd like to add it.
