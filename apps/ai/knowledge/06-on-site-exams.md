# On-site exams and location checks

## Location checks for on-site exams

An on-site exam checks that each student is in the right place before they start. On the On-site location step, turn on one or more methods: map area, school network and room code. Map area plus room code is the recommended combination. At least one method must be on before you can publish an on-site exam.

## Map area

Pin the exam hall on the map, or use Use my current location, and set a radius between 50 and 500 metres. In the lobby, the student's browser asks for permission to share its location, and the server checks the distance from the pin, taking the reported accuracy into account. Laptop locations can be approximate, so a slightly larger radius avoids refusing students who are in the room. Only the result of the check and the distance are stored, never the student's exact position.

## School network

Enter your school's network ranges (IPv4 or IPv6, with their prefix, for example 192.0.2.0/24). The server checks the address the student connects from. This does not work for students who use mobile data or a personal hotspot, so tell students to connect to the school network.

## Room code

The room code is a 6-digit code that changes every 60 seconds. Open it from Live sessions with Projector code, or from the exam, and show it on the projector. Students type the current code in the lobby. The previous code is still accepted for 15 seconds after a change, so a student who is typing is not refused.

## When a student fails the location check

A student who fails the check sees why, for example how far they are from the exam hall, and cannot start. If the student really is in the room, you can let them in manually from the live monitor with Let in during the entry window. This waives only the location check: the other entry requirements still apply, it gives no extra time, and the action is logged.

## Location checks during an on-site exam

When the map area or school network method is on, the student's browser repeats the location check about every five minutes during the exam. If a check confirms that the student is outside the area, the attempt is locked and you get an Out of area alert in the live monitor. You decide what to do: unlock the attempt or force-submit it. A check that simply cannot get a position does not lock the attempt.
