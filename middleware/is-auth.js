const jwt = require('jsonwebtoken');
const jwtSecret = require('../lib/jwtSecret');

module.exports = (req, res, next) => {
    req.isAuth = false;
    const authHeader = req.get('Authorization');
    if (!authHeader) return next();
    const token = authHeader.split(' ')[1];
    if (!token) return next();

    let decodedToken;
    try {
        decodedToken = jwt.verify(token, jwtSecret(), { algorithms: ['HS256'] });
    } catch (err) {
        if (/JWT_SECRET/.test(err.message)) console.error(err.message);
        return next();
    }
    if (!decodedToken || !decodedToken.userId) return next();
    req.isAuth = true;
    req.userId = decodedToken.userId;
    next();
};
