const person = {
  select: { id: true, fullName: true, username: true, avatarUrl: true, status: true },
};
const include = {
  startedBy: person,
  attendees: { include: { user: person }, orderBy: { user: { fullName: 'asc' } } },
};

export const meetingRepository = {
  findOngoing: (tx) => tx.meeting.findFirst({ where: { endedAt: null }, include }),
  find: (tx, id) => tx.meeting.findUnique({ where: { id }, include }),
  /** Stops two people ending or correcting the same meeting at once. */
  lock: (tx, id) => tx.$queryRaw`SELECT id FROM meetings WHERE id = ${id}::uuid FOR UPDATE`,
  listEnded: (tx, { skip, take }) =>
    tx.meeting.findMany({
      where: { endedAt: { not: null } },
      orderBy: [{ startedAt: 'desc' }, { id: 'asc' }],
      skip,
      take,
      include,
    }),
  countEnded: (tx) => tx.meeting.count({ where: { endedAt: { not: null } } }),
  create: (tx, data) => tx.meeting.create({ data }),
  update: (tx, id, data) => tx.meeting.update({ where: { id }, data }),
  remove: (tx, id) => tx.meeting.delete({ where: { id } }),

  addAttendance: (tx, rows) => tx.meetingAttendee.createMany({ data: rows }),
  setPresent: (tx, meetingId, userIds) =>
    Promise.all([
      tx.meetingAttendee.updateMany({
        where: { meetingId, userId: { in: userIds } },
        data: { present: true },
      }),
      tx.meetingAttendee.updateMany({
        where: { meetingId, userId: { notIn: userIds } },
        data: { present: false },
      }),
    ]),
  allAttendance: (tx) =>
    tx.meetingAttendee.findMany({
      where: { meeting: { endedAt: { not: null } } },
      select: { userId: true, present: true, meeting: { select: { startedAt: true } } },
    }),

  noticesOn: (tx, days) => tx.absenceNotice.findMany({ where: { day: { in: days } } }),
  noticesFrom: (tx, day) =>
    tx.absenceNotice.findMany({
      where: { day: { gte: day } },
      orderBy: [{ day: 'asc' }, { createdAt: 'asc' }],
      include: { user: person },
    }),
  findNotice: (tx, id) => tx.absenceNotice.findUnique({ where: { id } }),
  saveNotice: (tx, { userId, day, reason, now }) =>
    tx.absenceNotice.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, reason, createdAt: now, updatedAt: now },
      update: { reason, updatedAt: now },
    }),
  removeNotice: (tx, id) => tx.absenceNotice.delete({ where: { id } }),
};
