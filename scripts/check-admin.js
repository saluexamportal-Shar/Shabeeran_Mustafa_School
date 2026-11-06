const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

const prisma = new PrismaClient()

async function checkAdmin() {
    try {
        console.log('Checking admin users...\n')

        // Check for "admin" user
        const admin1 = await prisma.user.findUnique({
            where: { username: 'admin' },
        })

        if (admin1) {
            console.log('✓ User "admin" exists')
            console.log(`  ID: ${admin1.id}`)
            console.log(`  Role: ${admin1.role}`)
            console.log(`  Password hash: ${admin1.password.substring(0, 20)}...`)
            
            // Test password
            const isValid = await bcrypt.compare('admin123', admin1.password)
            console.log(`  Password "admin123" is valid: ${isValid ? '✓ YES' : '✗ NO'}`)
        } else {
            console.log('✗ User "admin" does NOT exist')
        }

        console.log('\n')

        // Check for "Ghulam Hyder Shar" user
        const admin2 = await prisma.user.findUnique({
            where: { username: 'Ghulam Hyder Shar' },
        })

        if (admin2) {
            console.log('✓ User "Ghulam Hyder Shar" exists')
            console.log(`  ID: ${admin2.id}`)
            console.log(`  Role: ${admin2.role}`)
            console.log(`  Password hash: ${admin2.password.substring(0, 20)}...`)
            
            // Test password
            const isValid = await bcrypt.compare('admin123', admin2.password)
            console.log(`  Password "admin123" is valid: ${isValid ? '✓ YES' : '✗ NO'}`)
        } else {
            console.log('✗ User "Ghulam Hyder Shar" does NOT exist')
        }

        console.log('\n')

        // List all users
        const allUsers = await prisma.user.findMany({
            select: {
                id: true,
                username: true,
                role: true,
            },
        })

        console.log(`Total users in database: ${allUsers.length}`)
        if (allUsers.length > 0) {
            console.log('\nAll users:')
            allUsers.forEach(user => {
                console.log(`  - ${user.username} (${user.role})`)
            })
        }

    } catch (error) {
        console.error('Error checking admin users:', error)
    } finally {
        await prisma.$disconnect()
    }
}

checkAdmin()
