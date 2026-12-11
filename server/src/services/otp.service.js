import { OTP } from '#src/config/constants.js';
import { otpModel } from '#src/models/otp.model.js';
import { redis } from '#src/integrations/redis.js';
import { hmac, randomDigits, safeEqual } from '#src/utils/crypto.js';
import { ApiError } from '#src/utils/ApiError.js';
import { notificationService } from './notification.service.js';

const targetHashOf = (purpose, target) => hmac(`otp-target:${purpose}:${target}`);
const codeHashOf = (targetHash, code) => hmac(`otp-code:${targetHash}:${code}`);
const GENERIC_INVALID = 'Invalid or expired code';

async function bumpCounter(key, ttlSec) {
  const n = await redis.incr(key);
  if (n === 1) await redis.expire(key, ttlSec);
  return n;
}

export const otpService = {
  /**
   * Issue a login OTP. Rate-limited per phone (cooldown + hourly cap) and per IP.
   * When `deliver` is false (e.g. no eligible account) we still apply limits and respond
   * identically so the endpoint cannot be used to discover accounts.
   * @param {{ phone: string, ip: string, deliver?: boolean }} input
   */
  async requestLoginOtp({ phone, ip, deliver = true }) {
    const targetHash = targetHashOf('LOGIN', phone);
    const cooldown = await redis.set(
      `otp:cd:${targetHash}`,
      '1',
      'EX',
      OTP.RESEND_COOLDOWN_SEC,
      'NX',
    );
    if (!cooldown) {
      const ttl = await redis.ttl(`otp:cd:${targetHash}`);
      throw Object.assign(
        ApiError.tooMany(`Please wait ${Math.max(ttl, 1)} seconds before requesting a new code`),
        { details: { retryAfterSec: ttl } },
      );
    }
    if ((await bumpCounter(`otp:cnt:${targetHash}`, 3600)) > OTP.MAX_PER_TARGET_PER_HOUR) {
      throw ApiError.tooMany('Too many codes requested for this number. Try again later.');
    }
    if ((await bumpCounter(`otp:ip:${ip}`, 3600)) > OTP.MAX_PER_IP_PER_HOUR) {
      throw ApiError.tooMany();
    }

    if (deliver) {
      const code = randomDigits(OTP.LENGTH);
      await otpModel.invalidateAll(targetHash, 'LOGIN');
      await otpModel.create({
        purpose: 'LOGIN',
        targetHash,
        codeHash: codeHashOf(targetHash, code),
        maxAttempts: OTP.MAX_ATTEMPTS,
        expiresAt: new Date(Date.now() + OTP.TTL_SEC * 1000),
        ip,
      });
      await notificationService.sendOtp(phone, code);
    }
    return { expiresInSec: OTP.TTL_SEC, resendInSec: OTP.RESEND_COOLDOWN_SEC };
  },

  /** Verify and consume a login OTP. Throws a generic error on any failure. */
  async verifyLoginOtp({ phone, code }) {
    const targetHash = targetHashOf('LOGIN', phone);
    const challenge = await otpModel.latestActive(targetHash, 'LOGIN');
    if (!challenge) throw ApiError.badRequest(GENERIC_INVALID);
    if (challenge.attempts >= challenge.maxAttempts) {
      await otpModel.consume(challenge.id);
      throw ApiError.badRequest('Too many attempts. Please request a new code.');
    }
    const ok = safeEqual(challenge.codeHash, codeHashOf(targetHash, String(code)));
    if (!ok) {
      const { attempts, maxAttempts } = await otpModel.incrementAttempts(challenge.id);
      if (attempts >= maxAttempts) await otpModel.consume(challenge.id);
      throw ApiError.badRequest(GENERIC_INVALID);
    }
    const consumed = await otpModel.consume(challenge.id);
    if (consumed.count === 0) throw ApiError.badRequest(GENERIC_INVALID);
    await redis.del(`otp:cd:${targetHash}`);
    return true;
  },
};
