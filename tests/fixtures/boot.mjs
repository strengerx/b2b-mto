// Windows process.kill terminates immediately rather than delivering SIGTERM.
process.on('message', message => {
    if (message === 'stop') process.emit('SIGTERM');
});
await import('../../server.js');
