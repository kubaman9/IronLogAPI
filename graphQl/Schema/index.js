const { buildSchema } = require('graphql');

module.exports = buildSchema(`
    
    type Session {
        weight: Int!
        date: String!
        seconds: Int!
        sets: Int
        reps: Int
    }

    type Lift {
        _id: ID!
        name: String!
        weight: Int
        sets: Int!
        reps: Int!
        type: String!
        creator: User!
        pastWeights: [Int!]
        sessions: [Session!]
    }

    type User {
        _id: ID!
        email: String!
        createdLifts: [Lift!]
    }

    type AuthData {
        userId: ID!
        token: String!
        tokenExpiration: Int!
    }

    type LeaderEntry {
        username: String!
        score: Int!
    }

    type Leaderboard {
        total: Int!
        rank: Int!
        percentile: Int!
        score: Int!
        ranked: Boolean!
        sessionsLogged: Int!
        sessionsNeeded: Int!
        top: [LeaderEntry!]!
    }

    input UserInput {
        email: String!
        password: String!
    }

    input SessionInput {
        date: String!
        weight: Int!
        sets: Int
        reps: Int
    }

    input LiftInput {
        name: String!
        weight: Int
        sets: Int!
        reps: Int!
        type: String!
        history: [SessionInput!]
    }

    type FriendPR { lift: String! weight: Int! date: String! }
    type FriendSummary {
        userId: ID!
        username: String!
        sharing: Boolean!
        ranked: Boolean!
        rank: Int!
        total: Int!
        score: Int!
        sessionsNeeded: Int!
        lastWorkout: String
        lastSplit: String
        nextSplit: String
        nextSplitChosen: Boolean!
        recentPrs: [FriendPR!]!
        unread: Int!
    }
    type FriendRequest { userId: ID! username: String! incoming: Boolean! createdAt: String! }
    type FriendsData {
        friends: [FriendSummary!]!
        requests: [FriendRequest!]!
        sharing: Boolean!
        mySplit: String
        mySplitChosen: Boolean!
    }
    type ChatMessage { id: ID! fromMe: Boolean! kind: String! text: String! split: String createdAt: String! }

    type BodyEntry { date: String! weight: Float! }
    type UserBody { entries: [BodyEntry!]! goal: Float }

    type WorkoutLogLift { name: String! type: String! }
    type WorkoutLog {
        date: String!
        mode: String!
        deload: Boolean
        pushIt: Boolean
        durationSec: Int!
        doneSets: Int!
        totalSets: Int!
        volume: Int!
        lifts: [WorkoutLogLift!]!
        prs: [String!]!
    }
    input WorkoutLogLiftInput { name: String! type: String! }
    input WorkoutLogInput {
        date: String!
        mode: String!
        deload: Boolean
        pushIt: Boolean
        durationSec: Int!
        doneSets: Int!
        totalSets: Int!
        volume: Int!
        lifts: [WorkoutLogLiftInput!]!
        prs: [String!]!
    }

    type RootQuery {
        userLifts: [Lift!]!
        leaderboard: Leaderboard!
        login(email: String!, password: String!): AuthData!
        userBody: UserBody!
        workoutHistory: [WorkoutLog!]!
        friends: FriendsData!
        messages(friendId: ID!): [ChatMessage!]!
    }

    type RootMutation {
        createLift(liftInput: LiftInput): Lift
        createUser(userInput: UserInput): User
        deleteLift(liftId: ID!): Lift
        editLift(liftId: ID!, liftInput: LiftInput): Lift
        logSession(liftId: ID!, weight: Int!, seconds: Int): Lift
        parseWorkoutNotes(text: String!, library: [String!]): String!
        logBodyweight(weight: Float!, date: String): UserBody!
        removeBodyweight(date: String!): UserBody!
        setBodyweightGoal(goal: Float): UserBody!
        logWorkout(workout: WorkoutLogInput!): [WorkoutLog!]!
        deleteAccount(password: String!): Boolean!
        reportProblem(message: String!, build: String, platform: String): Boolean!
        sendFriendRequest(username: String!): String!
        respondFriendRequest(userId: ID!, accept: Boolean!): Boolean!
        removeFriend(userId: ID!): Boolean!
        sendMessage(friendId: ID!, kind: String!, text: String, split: String): Boolean!
        setNextSplit(split: String): Boolean!
        setFriendSharing(on: Boolean!): Boolean!
        blockUser(userId: ID!, reason: String): Boolean!
        reportUser(userId: ID!, reason: String!): Boolean!
    }

    schema {
        query: RootQuery
        mutation: RootMutation
    }

`);