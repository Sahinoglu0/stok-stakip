const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');
const store = fs.readFileSync('js/store.js', 'utf8');
const app = fs.readFileSync('js/app.js', 'utf8');

html = html.replace('<script src="js/store.js"></script>', '<script>\n' + store + '\n</script>');
html = html.replace('<script src="js/app.js"></script>', '<script>\n' + app + '\n</script>');

fs.writeFileSync('index.html', html, 'utf8');
console.log('Successfully merged JS into HTML.');
