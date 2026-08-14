import { randomBytes } from 'node:crypto';
import type { User } from '../../generated/client';
import { prisma } from '../../lib/prisma';
import ApiError from '../../utils/ApiError';
import type { StorePlatform, UserResponse } from './user.types';

const toResponse = (user: User): UserResponse => ({
  id: user.id,
  email: user.email,
  name: user.name,
  credits: user.credits,
  plan: user.plan,
  storePlatform: user.storePlatform,
  storeName: user.storeName,
  apiKey: user.apiKey,
});

/** tf_live_ + 16 hex-ish chars. Shown and copied, never verified. */
const mintApiKey = (): string => `tf_live_${randomBytes(8).toString('hex')}`;

/**
 * Sign-in and sign-up are the same action. There is no password, so there is
 * nothing to check — an email either names an existing account or creates one.
 */
const signIn = async (email: string, name?: string): Promise<UserResponse> => {
  const user = await prisma.user.upsert({
    where: { email },
    update: name ? { name } : {},
    create: { email, ...(name ? { name } : {}) },
  });
  return toResponse(user);
};

const getById = async (id: string): Promise<UserResponse> => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new ApiError(401, 'Not signed in');
  return toResponse(user);
};

const connectStore = async (
  id: string,
  platform: StorePlatform,
  storeName: string,
): Promise<UserResponse> => {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new ApiError(401, 'Not signed in');

  const user = await prisma.user.update({
    where: { id },
    // Keep the key stable across reconnects, so a merchant who switches
    // platform does not silently invalidate a key they already pasted.
    data: { storePlatform: platform, storeName, apiKey: existing.apiKey ?? mintApiKey() },
  });
  return toResponse(user);
};

export const userService = { signIn, getById, connectStore };
