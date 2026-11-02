import { getHello } from './api.js';

const data = await getHello();
console.log(data.message);
