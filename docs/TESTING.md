# NFL Blitz verification matrix

Six runtime launches completed progressively more initialization but exited
on missing callbacks before a targetable game screen could be observed.
Building or registering functions does not establish gameplay compatibility.

| Area | Status |
| --- | --- |
| Original package import | Eight files verified; all data-block SHA-1 checks pass |
| Native generation/build | Windows x64 executable compiled and linked; latest completed normal baseline has 110,042 registrations; supplemental callbacks off |
| Runtime initialization | D3D12, function table, SDL input and isolated cache initialized; fast launch 3 also installed the guest graphics interrupt |
| Early runtime stops | Launch 1: 833DAF08; launch 2: 82BABAF0; fast launch 3: 82BACFD0; normal launch 4: 835F4F18; fast launch 5: 83553290; these repairs are now normal-generated; launch 6 stops on 82BDA350, LR 82BB27EC |
| Intro/title/main menu | Not yet tested |
| Team selection and match setup | Not yet tested |
| Kickoff, passing, running, tackling and scoring | Not yet tested |
| Complete offline game and postgame | Not yet tested |
| Pause, controls, back and quit | Not yet tested |
| Other offline modes and submenus | Not yet tested |
| Save, exit, restart and load | Not yet tested |
| Audio, visual accuracy and measured performance | Not yet tested |
| Clean rebuild and portable installation | Not yet tested |
| Online/account/purchase workflows | Excluded from initial testing |
| Android and replacement renderer | Deferred |

Require three consecutive fresh offline launches with completed gameplay before
expanding mode coverage. Record full-match results separately, including settings,
all quarters, final score and postgame transitions. Keep unentered, blocked and
partially tested paths explicit. Other games' results do not count.

Current gameplay gate: 0/3. All six launches exited naturally before a targetable
game screen was returned. No game button presses, intro, main-menu or on-field
coverage are counted. Online sign-in, purchases and other games were not touched.
