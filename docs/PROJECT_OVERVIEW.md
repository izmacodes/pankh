# PANKH — Project overview

## Problem (Track 1 · PS02 AccessQuest)
Most video games assume two working hands, clear vision and hearing. Assistive hardware such as adaptive controllers and eye trackers is expensive and scarce in India. Generic face-mouse tools make players with disabilities control games that were never designed for them, which leaves them at a permanent disadvantage. India has more than **2.68 crore** persons with disabilities (Census 2011, widely believed to be an undercount). Worldwide the figure is about **1.3 billion** (WHO 2022).

## Research gap
Perception-based assistive input (Camera Mouse 2002, Project Gameface 2023) and dynamic difficulty adjustment (Hunicke 2005) have been studied separately. Few systems adapt gameplay in a closed loop, in real time, to each player's live motor signals while running privately and efficiently on consumer NPUs. We **do not** claim to have invented face control.

## Solution
A 3D flight game that starts with **Ability Discovery**, a ~45 s warm-up (relaxed pace available) that measures which of 14 face signals a player controls reliably and assigns the best of them to steer-X, steer-Y and boost. If only two reliable signals are found, the game switches to 2D lanes with automatic height. If only one is found, it uses one-signal scanning. Six other channels (head + blink, eyes only, voice, one switch, keyboard/gamepad, audio-first) feed one **Intent Bus**. **Kite & Charkhi co-op** lets two players with different bodies fly one kite together. Perception runs on-device: MediaPipe in the browser, or OpenVINO™ on the Intel® Core™ Ultra NPU in the Edge Engine. The Edge Engine's **motion-aware scheduler** runs fewer inferences while the player is still.

## What is novel here, stated carefully
- Automatic, in-game discovery and assignment of controllable body signals by controllability, repeatability, onset and independence. It applies ability-based design (Wobbrock et al., 2011) automatically. **Possibly novel as an automated in-game method; a prior-art search is required.**
- Motion-aware inference rate with a latency guard on an NPU. This has a measurable hardware effect (fewer inferences per minute, less CPU), which is the strongest "technical effect" angle under India's CRI guidelines (Patents Act s.3(k)). **Needs measured data.**
- Asymmetric co-op where each player uses a different body channel.

> **Patent caution:** a public GitHub repo and demo count as public disclosure. Consult a registered patent agent before publishing anything you may want to file. This is not legal advice.

## Beneficiaries
Players with motor, visual or speech impairments (cerebral palsy, spinal cord injury, muscular dystrophy, stroke survivors), elderly players, special-education schools, caregivers and physiotherapists. Personas: **Arjun, 14** (CP, good head control, wants to play with his brother) · **Meera, 62** (stroke survivor, neck exercises, Free Flight) · **Kabir, 19** (low vision, audio-first).

## Why Intel AI PCs
Continuous camera (and microphone) processing of vulnerable users should stay **local, private, offline and low-latency**. Each part of the PC has its own job: the **NPU** runs always-on vision at low power, the **Arc™ iGPU** renders the game and can run Whisper bursts, and the **CPU** runs game logic.
Intel® XeSS is **not used**: it is a native DirectX/Vulkan upscaler and does not apply to a WebGL game.

## References (check each before citing on slides)
1. Wobbrock et al. (2011) Ability-Based Design. ACM TACCESS 3(3).
2. Betke, Gips, Fleming (2002) The Camera Mouse. IEEE TNSRE 10(1).
3. Yuan, Folmer, Harris (2011) Game accessibility: a survey. UAIS 10.
4. Grammenos, Savidis, Stephanidis (2009) Designing universally accessible games. ACM CIE 7(1).
5. Hunicke (2005) The case for dynamic difficulty adjustment in games. ACE.
6. Soukupová & Čech (2016) Real-Time Eye Blink Detection using Facial Landmarks. CVWW.
7. Kartynnik et al. (2019) Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs. arXiv:1907.06724.
8. Casiez, Roussel, Vogel (2012) 1€ Filter. CHI.
9. Radford et al. (2022) Whisper. arXiv:2212.04356.
10. WHO (2022) Global report on health equity for persons with disabilities. · Census of India 2011. · RPwD Act 2016. · Accessible India Campaign 2015.
11. Google Project Gameface · OpenVINO docs · MediaPipe Face Landmarker · Game Accessibility Guidelines · WCAG 2.1.
