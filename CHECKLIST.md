# Desktop update checklist

**Version going out:**
**Version most people have now:**
**Oldest version still in use:**
**Released by:**
**Date:**

Lines marked STOP hold the release. If a line doesn't apply to your app, strike it out and write why.

## 1. Before you build

- [ ] STOP: The version number is higher than every version you've ever published, including the ones you pulled
- [ ] STOP: The app ID (`appId`) is the same as last time. On Windows a new one looks like a different program
- [ ] The Electron version still gets security fixes. The Electron team supports the latest three major versions
- [ ] The new version can open files and settings written by the oldest version in use
- [ ] You know what happens if somebody goes back to the old version with data from the new one
- [ ] The release notes say what changed for the person using it, in words they'd use

## 2. Signing

Mac, on the finished app:

- [ ] STOP: `codesign --verify --deep --strict --verbose=2 "Your App.app"` reports no errors
- [ ] STOP: `spctl --assess --type execute --verbose "Your App.app"` says accepted
- [ ] `xcrun stapler validate "Your App.app"` finds the notarization ticket

Windows, in PowerShell on the finished installer:

- [ ] STOP: `Get-AuthenticodeSignature ".\Your App Setup.exe"` shows Valid
- [ ] STOP: The name on the certificate is the one the installed version expects. New certificate or new company name? A version signed with the old one has to go out first and list both names in `publisherName`
- [ ] Nobody will be locked out by a certificate that expires before the next release

## 3. The update files

- [ ] STOP: `node check-update-files.mjs <folder> --previous <last version>` finds no problems in your build
- [ ] The installers are uploaded first and the `.yml` files last, so no app is sent to a file that isn't there yet
- [ ] STOP: You downloaded everything back from the public address into an empty folder, and the script passes there too
- [ ] The `.yml` files aren't cached for hours by your CDN

## 4. Let the old app update itself

Running the new installer by hand proves the installer works. It says nothing about the update. Use a private update address, or a small rollout, with the version most people have now.

- [ ] STOP: Windows: the old version found the update, installed it and opened again
- [ ] STOP: Mac with Apple silicon: the same
- [ ] Mac with an Intel chip, if you still support it
- [ ] Linux, for each package type you publish
- [ ] The oldest version in use can make the jump in one go
- [ ] A Windows user without administrator rights can update
- [ ] The network was switched off halfway through the download. The old version still opened, and the update finished later
- [ ] STOP: After the update, sign-in, settings and local files are still there
- [ ] A document with unsaved changes was open when the app asked to restart, and nothing was lost
- [ ] The About window shows the new version

## 5. Letting it out

- [ ] It goes to a small share first (`stagingPercentage` in the `.yml` file), and the date for the next step is written here:
- [ ] If your build signs its `.yml` files, they were signed again after that edit
- [ ] Somebody is watching crash reports and support mail for the first two days. Name:
- [ ] It isn't the last working hour before a weekend

## 6. If it goes wrong

- [ ] Everyone knows that an installed update can't be called back. The fix is a new version with a higher number
- [ ] The build of that fix has been practiced, so it takes an hour and not a day
- [ ] There is a download page with a working installer, for people whose app no longer opens

## 7. A week later

- [ ] The share of people on the new version was checked. People who are stuck on an old one don't write in
- [ ] Every problem that got through has a new line in this list
