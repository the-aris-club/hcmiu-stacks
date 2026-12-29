import { EdusoftEmulator } from './server';

const port = Number.parseInt(process.env.PORT ?? '4010', 10);
const hostname = process.env.HOST ?? '127.0.0.1';
const emulator = new EdusoftEmulator();
const running = emulator.start({ port, hostname });
console.log('Edusoft emulator listening on ' + running.url);
console.log('Synthetic login: student.demo / demo-pass-1234');
