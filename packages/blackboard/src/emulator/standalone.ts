import { BlackboardEmulator } from './server';
import {
  DEFAULT_EMULATOR_API_KEY,
  DEFAULT_EMULATOR_API_SECRET,
  DEFAULT_EMULATOR_LOGIN_PASSWORD,
  DEFAULT_EMULATOR_LOGIN_USERNAME,
} from './state';

const parsedPort = Number.parseInt(process.env.PORT ?? '4011', 10);
const port = Number.isFinite(parsedPort) ? parsedPort : 4011;
const hostname = process.env.HOST ?? '127.0.0.1';

const emulator = new BlackboardEmulator();
const running = emulator.start({ port, hostname });

console.log('Blackboard emulator listening on ' + running.url);
console.log(
  'Synthetic web login: ' + DEFAULT_EMULATOR_LOGIN_USERNAME + ' / ' + DEFAULT_EMULATOR_LOGIN_PASSWORD,
);
console.log(
  'Synthetic REST API key/secret: ' + DEFAULT_EMULATOR_API_KEY + ' / ' + DEFAULT_EMULATOR_API_SECRET,
);
