import React from 'react';
import { useAuth } from '../context/AuthContext';
import { getRoleBadgeClasses } from '../lib/constants';

export default function TeamRosterCards({ teams, users, singleColumn = false }) {
  const { user } = useAuth();

  const visibleTeams =
    user && (user.role === 'junior' || user.role === 'senior') && user.teamId
      ? teams.filter((t) => t.id === user.teamId)
      : teams;

  if (visibleTeams.length === 0) {
    return (
      <p className="text-center text-sm text-zinc-500 py-10 bg-white rounded-2xl border border-black/10">
        No teams created yet.
      </p>
    );
  }

  const gridClass = singleColumn ? 'flex flex-col gap-4' : 'grid grid-cols-1 md:grid-cols-2 gap-5';

  return (
    <div className={gridClass}>
      {visibleTeams.map((team) => {
        const members = users.filter((u) => u.teamId === team.id);
        const countText = members.length === 1 ? '1 member' : `${members.length} members`;

        return (
          <div
            key={team.id}
            className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm"
          >
            <div className="flex justify-between items-start gap-2 mb-1">
              <h3 className="text-lg font-semibold text-[#111111]">{team.name}</h3>
              <span className="px-2 py-0.5 text-[0.6875rem] font-semibold rounded border border-black/10 bg-[#f7f7f8] text-zinc-600 uppercase whitespace-nowrap">
                {countText}
              </span>
            </div>
            <p className="text-[0.8125rem] text-zinc-500 mb-1">
              {team.description || 'No description provided'}
            </p>

            {members.length > 0 ? (
              <div className="mt-3 flex flex-col gap-2 border-t border-black/5 pt-2.5">
                {members.map((m) => {
                  const roleLabel =
                    m.role === 'junior'
                      ? 'SDE I (Tier 1)'
                      : m.role === 'senior'
                        ? 'SDE II (Tier 2)'
                        : m.role === 'teamadmin'
                          ? 'Team Lead (Tier 3)'
                          : m.role;
                  return (
                    <div
                      key={m.id}
                      className="flex justify-between items-center text-[0.8rem] gap-2"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-semibold text-[#111111]">{m.name}</span>
                        <span className="text-[0.7rem] text-zinc-500 ml-1.5">({m.email})</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[0.65rem] font-semibold rounded border uppercase whitespace-nowrap ${getRoleBadgeClasses(
                          m.role
                        )}`}
                      >
                        {roleLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2.5 text-xs text-zinc-400">No members assigned yet.</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
